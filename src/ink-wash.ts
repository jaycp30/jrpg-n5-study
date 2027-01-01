import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

/** How fast the clouds drift, in CSS pixels a second. */
const CLOUD_SPEED = 14
/** Slow clouds do not need more, and a low rate saves battery. */
const SKY_FRAMES_PER_SECOND = 15
/** The soft shading in corners is drawn smaller in a large window, which would be slow otherwise. */
const MOST_CORNER_PIXELS = 1_000_000

const NOISE = /* glsl */ `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
`

// Cloudy noise (red, green) repeats every 32 steps, fine grain (blue) every 256.
const NOISE_TEXTURE = /* glsl */ `
  varying vec2 vUv;
  ${NOISE}

  float tile(vec2 p, float period, float seed) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 corner = mod(vec4(cell, cell + 1.0), period) + seed;
    return mix(
      mix(hash(corner.xy), hash(corner.zy), f.x),
      mix(hash(corner.xw), hash(corner.zw), f.x),
      f.y
    );
  }

  float clouds(float seed) {
    float sum = 0.0;
    float size = 0.5;
    float period = 32.0;
    for (int i = 0; i < 4; i++) {
      sum += size * tile(vUv * period, period, seed + float(i) * 17.0);
      period *= 2.0;
      size *= 0.5;
    }
    return sum / 0.9375;
  }

  void main() {
    gl_FragColor = vec4(clouds(0.0), clouds(400.0), tile(vUv * 256.0, 256.0, 900.0), 1.0);
  }
`

const FULL_SCREEN = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

export type Pattern = 'none' | 'planks' | 'tiles' | 'stones' | 'grain' | 'leaves' | 'bricks'
const PATTERNS: Pattern[] = ['none', 'planks', 'tiles', 'stones', 'grain', 'leaves', 'bricks']

interface Paint {
  color: number
  pattern?: Pattern
  /** Size of one plank, tile or stone. */
  scale?: number
  /** The way wood grain runs: 0 is x, 1 is y and 2 is z. */
  along?: number
  /** Dark areas of this picture are drawn in ink. */
  drawing?: THREE.Texture
  /** Fill the whole part with ink. */
  solidInk?: boolean
  /** How brightly it shines when the lamps are lit, from 0 to 1. */
  glow?: number
  /** Parts with the same id have no ink line between them. */
  id?: number
}

let lastId = 0
// Ids are stored as half floats, which are exact up to 2048.
export const nextId = () => (lastId = (lastId % 2000) + 1)
/** Smoke and steam have this id, which gets only a faint ink line. */
export const MIST = 2040

/** Writes shape (normal, id, depth) and flat colour. The light comes from a separate render. */
export function paint({ color, pattern = 'none', scale = 0.3, along = 0, drawing, solidInk = false, glow = 0, id = nextId() }: Paint): THREE.ShaderMaterial {
  const { r, g, b } = new THREE.Color(color).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace)
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Vector3(r, g, b) },
      uId: { value: id },
      uPattern: { value: PATTERNS.indexOf(pattern) },
      uScale: { value: scale },
      uAlong: { value: along },
      uDrawing: { value: drawing ?? null },
      uHasDrawing: { value: drawing !== undefined },
      uSolidInk: { value: solidInk },
      uGlow: { value: glow },
    },
    vertexShader: /* glsl */ `
      out vec3 vPosition;
      out vec3 vObjectNormal;
      out vec3 vViewNormal;
      out float vDepth;
      out vec2 vUv;

      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vPosition = position;
        vObjectNormal = normal;
        vViewNormal = normalMatrix * normal;
        vDepth = -view.z;
        vUv = uv;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uId;
      uniform int uPattern;
      uniform float uScale;
      uniform int uAlong;
      uniform sampler2D uDrawing;
      uniform bool uHasDrawing;
      uniform bool uSolidInk;
      uniform float uGlow;
      in vec3 vPosition;
      in vec3 vObjectNormal;
      in vec3 vViewNormal;
      in float vDepth;
      in vec2 vUv;
      layout(location = 0) out vec4 outShape;
      layout(location = 1) out vec4 outColor;
      ${NOISE}

      const float LINE = 0.018;

      float line(float distance) {
        return 1.0 - smoothstep(LINE * 0.4, LINE, distance);
      }

      /** Distance to the nearest gap between stones, and a random value per stone. */
      vec2 stones(vec2 p) {
        vec2 cell = floor(p);
        float nearest = 9.0;
        float second = 9.0;
        float id = 0.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 c = cell + vec2(x, y);
            vec2 centre = c + 0.5 + 0.38 * (vec2(hash(c), hash(c + 31.7)) - 0.5) * 2.0;
            float d = length(p - centre);
            if (d < nearest) { second = nearest; nearest = d; id = hash(c + 7.1); }
            else if (d < second) second = d;
          }
        }
        return vec2(second - nearest, id);
      }

      void main() {
        vec3 facing = abs(vObjectNormal);
        vec2 p = facing.y > max(facing.x, facing.z) ? vPosition.xz : facing.x > facing.z ? vPosition.zy : vPosition.xy;
        vec2 bent = p + (vec2(noise(p * 3.0), noise(p * 3.0 + 50.0)) - 0.5) * 0.05;
        float ink = 0.0;
        float shade = 1.0;

        if (uPattern == 1) {
          float plank = floor(bent.x / uScale);
          ink = line(abs(fract(bent.x / uScale + 0.5) - 0.5) * uScale);
          shade = 0.9 + 0.2 * hash(vec2(plank, 3.0));
        } else if (uPattern == 2) {
          float row = floor(bent.y / uScale);
          vec2 q = vec2(bent.x / uScale + 0.5 * mod(row, 2.0), bent.y / uScale);
          float across = fract(q.x) - 0.5;
          float curve = 1.1 * across * across;
          float up = fract(q.y);
          ink = max(line(abs(up - curve) * uScale), up > curve ? line((0.5 - abs(across)) * uScale) * 0.7 : 0.0);
          float tileRow = up > curve ? row : row - 1.0;
          shade = 0.86 + 0.26 * hash(vec2(floor(bent.x / uScale + 0.5 * mod(tileRow, 2.0)), tileRow));
        } else if (uPattern == 3) {
          vec2 stone = stones(bent / uScale);
          ink = line(stone.x * uScale * 0.6);
          shade = 0.88 + 0.2 * stone.y;
        } else if (uPattern == 4) {
          vec2 q = facing.y > max(facing.x, facing.z) ? (uAlong == 2 ? p.yx : p) : uAlong == 1 ? p.yx : p;
          float rings = 5.0 * noise(vec2(q.x * 1.2, q.y * 9.0) / max(uScale, 0.01) * 0.3);
          // Measured in pixels, because a line thinner than a pixel breaks up into dots.
          float perPixel = fwidth(rings);
          float distance = abs(fract(rings + 0.5) - 0.5) / max(perPixel, 0.004);
          // Lines that are too close together would run into one dark patch.
          ink = 0.6 * (1.0 - smoothstep(0.6, 1.5, distance)) * (1.0 - smoothstep(0.12, 0.3, perPixel));
        } else if (uPattern == 5) {
          vec2 q = bent / uScale;
          vec2 cell = floor(q);
          vec2 leaf = fract(q) - 0.5 - 0.3 * (vec2(hash(cell), hash(cell + 31.7)) - 0.5);
          ink = leaf.y < 0.0 ? line(abs(length(leaf) - 0.27) * uScale) * step(0.5, hash(cell + 7.1)) : 0.0;
          // Single leaves are lighter or darker than the ones around them.
          shade = 0.8 + 0.4 * noise(p * 4.0 + 9.0) + 0.34 * (vUv.x - 0.5);
        } else if (uPattern == 6) {
          float row = floor(bent.y / uScale);
          vec2 q = vec2(bent.x / (uScale * 2.1) + 0.5 * mod(row, 2.0), bent.y / uScale);
          ink = max(line(abs(fract(q.y + 0.5) - 0.5) * uScale), line(abs(fract(q.x + 0.5) - 0.5) * uScale * 2.1));
          shade = 0.86 + 0.26 * hash(floor(q));
        }

        // Lines drawn by hand skip in places.
        ink *= smoothstep(0.22, 0.42, noise(p * 4.0 + 80.0));
        // Above 1.0 means drawn on purpose, so it comes out darker than a texture line.
        if (uHasDrawing) ink = max(ink, 2.0 * (1.0 - texture(uDrawing, vUv).r));
        if (uSolidInk) ink = 2.0;

        vec3 normal = normalize(gl_FrontFacing ? vViewNormal : -vViewNormal);
        outShape = vec4(normal.xy, uId, vDepth);
        // Above 0 is ink and below 0 is glow. Nothing needs both.
        outColor = vec4(uColor * shade, uGlow > 0.0 ? -uGlow : ink);
      }
    `,
  })
}

/** Used by the room and by the sky, so that both are on the same paper. */
const ON_PAPER = /* glsl */ `
  uniform vec2 uSize;
  uniform float uEvening;
  uniform float uNight;
  uniform sampler2D tNoise;
  varying vec2 vUv;

  float fbm(vec2 p) {
    return texture2D(tNoise, p / 32.0).r;
  }

  float noise(vec2 p) {
    return texture2D(tNoise, p / 256.0).b;
  }

  const vec3 PAPER = vec3(0.972, 0.945, 0.882);
  /** Paint under the moon is darker and bluer. */
  const vec3 MOONLIGHT = vec3(0.47, 0.52, 0.74);

  /** More pigment makes a watercolour deeper, not just darker. */
  vec3 pigment(vec3 color, float density) {
    return clamp(color - (color - color * color) * (density - 1.0), 0.0, 1.0);
  }

  float toothAt(vec2 p) {
    return 0.6 * noise(p * 0.75) + 0.4 * noise(p * 0.33 + 5.0);
  }

  vec3 paperAt(vec2 p, float tooth) {
    return PAPER * (0.955 + 0.06 * tooth) - 0.02 * smoothstep(0.55, 0.8, fbm(p * 0.006 + 60.0));
  }
`

/** Draws a scene as ink lines and watercolour on paper. Every mesh needs a paint() material. */
export class InkWash {
  readonly #renderer: THREE.WebGLRenderer
  readonly #shape = new THREE.WebGLRenderTarget(1, 1, {
    count: 2,
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  })
  readonly #light = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  // Calculating the noise once and reusing it is much faster than doing it for every pixel.
  readonly #noise = new THREE.WebGLRenderTarget(1024, 1024, {
    type: THREE.HalfFloatType,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    depthBuffer: false,
  })
  readonly #white = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  /** How closed in each place is, from 0 to 1. It is soft, so a small picture is enough. */
  readonly #corners = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  readonly #cornerShading = new THREE.ShaderMaterial({
    uniforms: {
      tShape: { value: this.#shape.textures[0] },
      uSize: { value: new THREE.Vector2() },
      uPixelsPerUnit: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: FULL_SCREEN,
    fragmentShader: /* glsl */ `
      uniform sampler2D tShape;
      uniform vec2 uSize;
      uniform float uPixelsPerUnit;
      varying vec2 vUv;

      /** How far away things still darken each other, in units of the scene. */
      const float REACH = 0.6;
      const float SAMPLES = 12.0;

      bool isSolid(float id) {
        return id > 0.5 && id < ${MIST}.0 - 0.5;
      }

      void main() {
        vec4 here = texture2D(tShape, vUv);
        float closed = 0.0;
        if (isSolid(here.z)) {
          vec3 normal = vec3(here.xy, sqrt(max(0.0, 1.0 - dot(here.xy, here.xy))));
          // Each pixel in a block of 4 by 4 looks in other directions. The picture averages the block.
          vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
          float turn = (cell.x + 4.0 * cell.y) / 16.0;
          for (float i = 0.0; i < SAMPLES; i++) {
            float angle = (i + turn) * 2.39996;
            vec2 offset = vec2(cos(angle), sin(angle)) * REACH * sqrt((i + 0.2 + 0.8 * turn) / SAMPLES);
            vec4 there = texture2D(tShape, vUv + offset * uPixelsPerUnit / uSize);
            if (!isSolid(there.z)) continue;
            vec3 way = vec3(offset, here.w - there.w);
            float distance = length(way);
            // The small amount taken off keeps flat and gently curved surfaces clean.
            closed += max(0.0, dot(normal, way) / distance - 0.12) * (1.0 - smoothstep(REACH * 0.5, REACH * 1.6, distance));
          }
        }
        gl_FragColor = vec4(closed / SAMPLES, 0.0, 0.0, 1.0);
      }
    `,
  })
  readonly #cornersQuad = new FullScreenQuad(this.#cornerShading)
  readonly #picture = new THREE.ShaderMaterial({
    uniforms: {
      tCorners: { value: this.#corners.texture },
      uCornersSize: { value: new THREE.Vector2() },
      tShape: { value: this.#shape.textures[0] },
      tColor: { value: this.#shape.textures[1] },
      tLight: { value: this.#light.texture },
      tNoise: { value: this.#noise.texture },
      uSize: { value: new THREE.Vector2() },
      uPen: { value: 1 },
      uEvening: { value: 0 },
      uNight: { value: 0 },
      uLamps: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: FULL_SCREEN,
    fragmentShader: /* glsl */ `
      uniform sampler2D tShape;
      uniform sampler2D tColor;
      uniform sampler2D tLight;
      uniform sampler2D tCorners;
      uniform vec2 uCornersSize;
      uniform float uPen;
      uniform float uLamps;
      ${ON_PAPER}

      const vec3 INK = vec3(0.2, 0.15, 0.14);
      const float MIST = ${MIST}.0;

      vec2 wobble(vec2 p, float size, float seed) {
        return (texture2D(tNoise, (p + seed) / 32.0).rg - 0.5) * size;
      }

      void main() {
        // All sizes below are in CSS pixels, so phones and laptops look alike.
        vec2 p = vUv * uSize;
        vec2 lineUv = (p + wobble(p * 0.03, 5.0 * uPen, 0.0)) / uSize;
        vec2 washUv = (p + wobble(p * 0.022, 8.0 * uPen, 90.0)) / uSize;

        float tooth = toothAt(p);
        vec3 paper = paperAt(p, tooth);

        // Ink: look around in a circle for another object, or a fold in this one.
        vec4 here = texture2D(tShape, lineUv);
        float pressure = noise(p * 0.021 + 11.0);
        float reach = mix(0.75, 1.5, pressure) * uPen;
        float outline = 0.0;
        float fold = 0.0;
        for (int i = 0; i < 12; i++) {
          float angle = float(i) * 0.5236;
          vec4 there = texture2D(tShape, lineUv + vec2(cos(angle), sin(angle)) * reach / uSize);
          bool other = abs(there.z - here.z) > 0.5;
          float gap = abs(there.w - here.w);
          if (max(here.z, there.z) > MIST - 0.5) { outline += other ? 0.16 : 0.0; continue; }
          if (other) outline += gap > 0.25 ? 1.0 : 0.72;
          else if (gap > 0.35) outline += 0.8;
          else if (length(there.xy - here.xy) > 0.28) fold += 1.0;
        }
        float ink = smoothstep(0.1, 0.42, outline / 12.0) * mix(0.62, 1.0, pressure);
        ink = max(ink, smoothstep(0.12, 0.45, fold / 12.0) * mix(0.3, 0.75, pressure));
        ink = max(ink, min(max(texture2D(tColor, lineUv).a, 0.0) * mix(0.32, 0.66, noise(p * 0.04 + 70.0)), 0.92) * step(0.5, here.z));
        ink *= 0.86 + 0.14 * tooth;

        // Wash: colour that does not quite meet the ink.
        vec3 color = vec3(0.0);
        float covered = 0.0;
        float glow = 0.0;
        float id = texture2D(tShape, washUv).z;
        float edge = 0.0;
        for (int i = 0; i < 10; i++) {
          float angle = float(i) * 0.6283 + 0.3;
          vec2 direction = vec2(cos(angle), sin(angle));
          vec2 near = washUv + direction * 1.1 / uSize;
          float isPainted = step(0.5, texture2D(tShape, near).z);
          vec4 paint = texture2D(tColor, near);
          color += paint.rgb * isPainted;
          glow += max(-paint.a, 0.0) * isPainted;
          covered += isPainted;
          edge += step(0.5, abs(texture2D(tShape, washUv + direction * 5.0 * uPen / uSize).z - id));
        }
        color /= max(covered, 1.0);
        glow /= max(covered, 1.0);
        covered /= 10.0;
        edge /= 10.0;

        // The sun is white and the lamps are red, so blue is the sun alone and the rest of the red is lamplight.
        vec3 lights = texture2D(tLight, washUv).rgb;
        float cloudy = (fbm(p * 0.018 + 33.0) - 0.5) * 0.3;
        float light = lights.b + cloudy;
        float lamp = uLamps * smoothstep(0.02, 0.75, lights.r - lights.b + cloudy * 0.6);
        vec3 tone = mix(vec3(0.56, 0.55, 0.72), vec3(0.85, 0.82, 0.87), smoothstep(0.34, 0.5, light));
        tone = mix(tone, vec3(1.05, 1.04, 1.0), smoothstep(0.66, 0.86, light));
        vec3 hour = mix(mix(vec3(1.0), vec3(1.07, 0.85, 0.68), uEvening), MOONLIGHT, uNight);
        // Around a lamp the colours come back, but warmer.
        color = min(color * mix(tone * hour, vec3(1.1, 0.88, 0.62), lamp), 1.0);

        // Paint collects where things meet.
        float corner = 0.0;
        // From the point between four pixels, four reads cover a whole block of 4 by 4 evenly.
        vec2 between = floor(washUv * uCornersSize + 0.5);
        for (int i = 0; i < 4; i++) {
          corner += 0.25 * texture2D(tCorners, (between + vec2(i % 2, i / 2) * 2.0 - 1.0) / uCornersSize).r;
        }
        corner = smoothstep(0.015, 0.24, corner + cloudy * 0.05);

        float pool = fbm(p * 0.011 + 7.0);
        float density = 1.0 + (pool - 0.5) * 2.0 + (tooth - 0.5) * 0.55 + smoothstep(0.02, 0.4, edge) * 0.6 + corner * 0.8;
        color = pigment(color, density) * mix(vec3(1.0), vec3(0.68, 0.62, 0.7), corner);
        // Thin places where the paper shows through.
        float thin = smoothstep(0.56, 0.8, fbm(p * 0.016 + 120.0)) * smoothstep(0.6, 0.9, light);
        color = mix(color, paper * mix(vec3(1.0), MOONLIGHT, uNight * (1.0 - lamp)), (0.08 + 0.5 * thin) * (1.0 - 0.6 * uNight));
        // A lit window is brightest in the middle of a wash and uneven like the rest.
        color = mix(color, vec3(1.0, 0.84, 0.5) * (0.94 + 0.12 * pool), uLamps * glow);

        // Only the room. The alpha says how much of the sky it hides.
        ink = clamp(ink, 0.0, 1.0);
        vec3 room = color * (0.97 + 0.05 * tooth) * covered;
        gl_FragColor = vec4(mix(room, INK, ink), mix(covered, 1.0, ink));
      }
    `,
  })
  readonly #quad = new FullScreenQuad(this.#picture)
  /** The finished room. The sky moves behind it without drawing the room again. */
  readonly #room = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  })
  readonly #sky = new THREE.ShaderMaterial({
    uniforms: {
      tRoom: { value: this.#room.texture },
      tNoise: { value: this.#noise.texture },
      // The same objects as in the room, so they always have the same values.
      uSize: this.#picture.uniforms.uSize!,
      uEvening: this.#picture.uniforms.uEvening!,
      uNight: this.#picture.uniforms.uNight!,
      uDrift: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: FULL_SCREEN,
    fragmentShader: /* glsl */ `
      uniform sampler2D tRoom;
      uniform float uDrift;
      ${ON_PAPER}

      /** Blue paint on wet paper. The clouds are where the paper was left bare. */
      vec3 clearSky(vec2 p, float tooth, vec3 paper) {
        float pool = fbm(p * 0.011 + 7.0);
        // Two layers at different speeds, so the clouds slowly change shape as they drift.
        vec2 far = (p - vec2(uDrift, 0.0)) * vec2(0.0026, 0.0056);
        vec2 near = (p - vec2(uDrift * 1.5, 0.0)) * vec2(0.007, 0.012);
        float cloud = 0.7 * fbm(far + 150.0) + 0.3 * fbm(near + 20.0);
        float height = vUv.y;
        float bare = smoothstep(0.45, 0.6, cloud);
        // Paint collects where it meets a cloud.
        float cloudEdge = smoothstep(0.38, 0.47, cloud) * (1.0 - bare);

        // The low sky turns gold first. Blue mixed straight into mauve is grey, which looks like bad weather.
        float gold = smoothstep(0.0, 0.5, uEvening);
        vec3 high = mix(vec3(0.6, 0.76, 0.85), vec3(0.72, 0.62, 0.7), uEvening);
        vec3 low = mix(vec3(0.84, 0.88, 0.85), vec3(0.97, 0.76, 0.58), gold);
        high = mix(high, vec3(0.25, 0.31, 0.5), uNight);
        low = mix(low, vec3(0.5, 0.48, 0.64), uNight);
        vec3 blue = mix(low, high, smoothstep(0.35 + 0.2 * gold, 1.0 + 0.1 * gold, height));
        blue = pigment(blue, 0.7 + 0.8 * pool + 0.2 * cloudEdge + 0.3 * tooth) * (paper / PAPER);
        // A cloud keeps a little colour in its shaded parts, and is peach in the evening.
        vec3 cloudColor = paper * mix(mix(vec3(1.0), vec3(1.0, 0.93, 0.85), gold), vec3(0.48, 0.5, 0.68), uNight);
        cloudColor = mix(cloudColor, blue, 0.3 * smoothstep(0.45, 0.7, fbm(near * 1.3 + 70.0)));
        // The paint runs out beside the room. With sky under the floor, the room would seem to fly.
        // This edge only creeps, like water in paper.
        float creep = 0.06 * (fbm(vec2(uDrift * 0.004, 40.0) + p * 0.003) - 0.5);
        float painted = smoothstep(0.2, 0.62, height + (fbm(p * 0.006 + 240.0) - 0.5) * 0.35 + creep);
        vec3 sky = mix(blue, cloudColor, bare * 0.9);
        // Stars are drops of white paint, and only where there is no cloud.
        vec2 cell = floor(p / 46.0);
        vec2 star = (cell + 0.2 + 0.6 * vec2(noise(cell + 3.0), noise(cell + 77.0))) * 46.0;
        float drop = 1.0 - smoothstep(0.5, 1.5, length(p - star) / (0.5 + 0.9 * noise(cell + 31.0)));
        sky = mix(sky, PAPER, uNight * drop * step(0.45, noise(cell + 140.0)) * (1.0 - bare) * smoothstep(0.4, 0.75, height));
        // At night the whole sheet gets a dark wash first, because bare paper would be brighter than the lamps.
        vec3 sheet = paper * mix(vec3(1.0), vec3(0.4, 0.42, 0.6), uNight);
        return mix(sheet, sky, painted * mix(0.62, 0.9, uNight));
      }

      void main() {
        vec2 p = vUv * uSize;
        float tooth = toothAt(p);
        vec3 paper = paperAt(p, tooth);
        vec3 sky = clearSky(p, tooth, paper);
        vec4 room = texture2D(tRoom, vUv);
        gl_FragColor = vec4(room.rgb + sky * (1.0 - room.a), 1.0);
      }
    `,
  })
  readonly #skyQuad = new FullScreenQuad(this.#sky)
  readonly #reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  #lastSkyFrame = 0
  #hasRoom = false

  constructor(renderer: THREE.WebGLRenderer) {
    this.#renderer = renderer
    // Only the light needs the shadows. Otherwise they are drawn again for the shapes.
    renderer.shadowMap.autoUpdate = false
    const noise = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: FULL_SCREEN, fragmentShader: NOISE_TEXTURE }))
    renderer.setRenderTarget(this.#noise)
    noise.render(renderer)
    renderer.setRenderTarget(null)
    noise.material.dispose()
    requestAnimationFrame(this.#moveSky)
  }

  #moveSky = (now: number): void => {
    requestAnimationFrame(this.#moveSky)
    if (now - this.#lastSkyFrame < 1000 / SKY_FRAMES_PER_SECOND - 3) return
    // After a pause, such as a hidden tab, the clouds should not jump.
    const seconds = Math.min(0.1, (now - this.#lastSkyFrame) / 1000)
    this.#lastSkyFrame = now
    if (!this.#hasRoom || this.#reducedMotion.matches) return
    this.#sky.uniforms.uDrift!.value += CLOUD_SPEED * seconds
    this.#drawOnScreen()
  }

  #drawRoom(): void {
    this.#renderer.setRenderTarget(this.#corners)
    this.#cornersQuad.render(this.#renderer)
    this.#renderer.setRenderTarget(this.#room)
    this.#quad.render(this.#renderer)
    this.#renderer.setRenderTarget(null)
  }

  #drawOnScreen(): void {
    this.#renderer.setRenderTarget(null)
    this.#skyQuad.render(this.#renderer)
  }

  /** pixelsPerUnit is how big one unit of the scene is on screen. Smaller drawings get a finer pen. */
  setSize(width: number, height: number, pixelRatio: number, pixelsPerUnit: number): void {
    // Lines need two samples per pixel, even on a plain screen.
    const detail = Math.max(2, pixelRatio)
    this.#shape.setSize(width * detail, height * detail)
    this.#light.setSize(width * pixelRatio, height * pixelRatio)
    this.#room.setSize(Math.floor(width * pixelRatio), Math.floor(height * pixelRatio))
    const smaller = Math.min(1, Math.sqrt(MOST_CORNER_PIXELS / (width * height)))
    this.#corners.setSize(Math.round(width * smaller), Math.round(height * smaller))
    this.#picture.uniforms.uCornersSize!.value.set(this.#corners.width, this.#corners.height)
    this.#cornerShading.uniforms.uSize!.value.set(width, height)
    this.#cornerShading.uniforms.uPixelsPerUnit!.value = pixelsPerUnit
    this.#picture.uniforms.uSize!.value.set(width, height)
    this.#picture.uniforms.uPen!.value = THREE.MathUtils.clamp(pixelsPerUnit / 64, 0.55, 1.4)
  }

  /** 0 is day, 1 is late evening and 2 is night. */
  setEvening(amount: number): void {
    this.#picture.uniforms.uEvening!.value = Math.min(1, amount)
    this.#picture.uniforms.uNight!.value = Math.max(0, amount - 1)
    // People switch the lamps on before it is quite dark.
    this.#picture.uniforms.uLamps!.value = THREE.MathUtils.smoothstep(amount, 0.5, 0.95)
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const renderer = this.#renderer
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(this.#shape)
    renderer.clear()
    renderer.render(scene, camera)

    scene.overrideMaterial = this.#white
    renderer.shadowMap.needsUpdate = true
    renderer.setClearColor(0xffffff, 1)
    renderer.setRenderTarget(this.#light)
    renderer.clear()
    renderer.render(scene, camera)
    scene.overrideMaterial = null

    this.#drawRoom()
    this.#hasRoom = true
    this.#drawOnScreen()
  }
}
