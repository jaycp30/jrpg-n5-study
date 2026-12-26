import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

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
  /** Dark areas of this picture are drawn in ink. */
  drawing?: THREE.Texture
  /** Fill the whole part with ink. */
  solidInk?: boolean
  /** Parts with the same id have no ink line between them. */
  id?: number
}

let lastId = 0
// Ids are stored as half floats, which are exact up to 2048.
export const nextId = () => (lastId = (lastId % 2000) + 1)

/** Writes shape (normal, id, depth) and flat colour. The light comes from a separate render. */
export function paint({ color, pattern = 'none', scale = 0.3, drawing, solidInk = false, id = nextId() }: Paint): THREE.ShaderMaterial {
  const { r, g, b } = new THREE.Color(color).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace)
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Vector3(r, g, b) },
      uId: { value: id },
      uPattern: { value: PATTERNS.indexOf(pattern) },
      uScale: { value: scale },
      uDrawing: { value: drawing ?? null },
      uHasDrawing: { value: drawing !== undefined },
      uSolidInk: { value: solidInk },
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
      uniform sampler2D uDrawing;
      uniform bool uHasDrawing;
      uniform bool uSolidInk;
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
          float lines = fract(5.0 * noise(vec2(p.x * 1.2, p.y * 9.0) / max(uScale, 0.01) * 0.3));
          ink = 0.7 * smoothstep(0.9, 0.97, lines);
        } else if (uPattern == 5) {
          vec2 q = bent / uScale;
          vec2 cell = floor(q);
          vec2 leaf = fract(q) - 0.5 - 0.3 * (vec2(hash(cell), hash(cell + 31.7)) - 0.5);
          ink = leaf.y < 0.0 ? line(abs(length(leaf) - 0.27) * uScale) * step(0.5, hash(cell + 7.1)) : 0.0;
          shade = 0.8 + 0.4 * noise(p * 4.0 + 9.0);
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
        outColor = vec4(uColor * shade, ink);
      }
    `,
  })
}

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
  readonly #picture = new THREE.ShaderMaterial({
    uniforms: {
      tShape: { value: this.#shape.textures[0] },
      tColor: { value: this.#shape.textures[1] },
      tLight: { value: this.#light.texture },
      tNoise: { value: this.#noise.texture },
      uSize: { value: new THREE.Vector2() },
      uPen: { value: 1 },
      uCentre: { value: new THREE.Vector2(0.5, 0.5) },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: FULL_SCREEN,
    fragmentShader: /* glsl */ `
      uniform sampler2D tShape;
      uniform sampler2D tColor;
      uniform sampler2D tLight;
      uniform vec2 uSize;
      uniform float uPen;
      uniform vec2 uCentre;
      uniform sampler2D tNoise;
      varying vec2 vUv;

      float fbm(vec2 p) {
        return texture2D(tNoise, p / 32.0).r;
      }

      float noise(vec2 p) {
        return texture2D(tNoise, p / 256.0).b;
      }

      const vec3 PAPER = vec3(0.972, 0.945, 0.882);
      const vec3 INK = vec3(0.2, 0.15, 0.14);

      /** More pigment makes a watercolour deeper, not just darker. */
      vec3 pigment(vec3 color, float density) {
        return clamp(color - (color - color * color) * (density - 1.0), 0.0, 1.0);
      }

      vec2 wobble(vec2 p, float size, float seed) {
        return (texture2D(tNoise, (p + seed) / 32.0).rg - 0.5) * size;
      }

      void main() {
        // All sizes below are in CSS pixels, so phones and laptops look alike.
        vec2 p = vUv * uSize;
        vec2 lineUv = (p + wobble(p * 0.03, 5.0 * uPen, 0.0)) / uSize;
        vec2 washUv = (p + wobble(p * 0.022, 8.0 * uPen, 90.0)) / uSize;

        float tooth = 0.6 * noise(p * 0.75) + 0.4 * noise(p * 0.33 + 5.0);
        vec3 paper = PAPER * (0.955 + 0.06 * tooth) - 0.02 * smoothstep(0.55, 0.8, fbm(p * 0.006 + 60.0));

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
          if (other) outline += gap > 0.25 ? 1.0 : 0.72;
          else if (gap > 0.35) outline += 0.8;
          else if (length(there.xy - here.xy) > 0.28) fold += 1.0;
        }
        float ink = smoothstep(0.1, 0.42, outline / 12.0) * mix(0.62, 1.0, pressure);
        ink = max(ink, smoothstep(0.12, 0.45, fold / 12.0) * mix(0.3, 0.75, pressure));
        ink = max(ink, min(texture2D(tColor, lineUv).a * mix(0.32, 0.66, noise(p * 0.04 + 70.0)), 0.92) * step(0.5, here.z));
        ink *= 0.86 + 0.14 * tooth;

        // Wash: colour that does not quite meet the ink.
        vec3 color = vec3(0.0);
        float covered = 0.0;
        float id = texture2D(tShape, washUv).z;
        float edge = 0.0;
        for (int i = 0; i < 10; i++) {
          float angle = float(i) * 0.6283 + 0.3;
          vec2 direction = vec2(cos(angle), sin(angle));
          vec2 near = washUv + direction * 1.1 / uSize;
          float isPainted = step(0.5, texture2D(tShape, near).z);
          color += texture2D(tColor, near).rgb * isPainted;
          covered += isPainted;
          edge += step(0.5, abs(texture2D(tShape, washUv + direction * 5.0 * uPen / uSize).z - id));
        }
        color /= max(covered, 1.0);
        covered /= 10.0;
        edge /= 10.0;

        float light = texture2D(tLight, washUv).r + (fbm(p * 0.018 + 33.0) - 0.5) * 0.3;
        vec3 tone = mix(vec3(0.56, 0.55, 0.72), vec3(0.85, 0.82, 0.87), smoothstep(0.34, 0.5, light));
        tone = mix(tone, vec3(1.05, 1.04, 1.0), smoothstep(0.66, 0.86, light));
        color = min(color * tone, 1.0);

        float pool = fbm(p * 0.011 + 7.0);
        float density = 1.0 + (pool - 0.5) * 2.0 + (tooth - 0.5) * 0.55 + smoothstep(0.02, 0.4, edge) * 0.6;
        color = pigment(color, density);
        // Thin places where the paper shows through.
        float thin = smoothstep(0.56, 0.8, fbm(p * 0.016 + 120.0)) * smoothstep(0.6, 0.9, light);
        color = mix(color, paper, 0.08 + 0.5 * thin);

        // A loose wash behind everything.
        vec2 fromCentre = (p - uCentre * uSize) / min(uSize.x * 1.35, uSize.y * 1.25);
        float distance = length(fromCentre * vec2(0.92, 1.12)) + (fbm(p * 0.007 + 200.0) - 0.5) * 0.42;
        float splash = 1.0 - smoothstep(0.53, 0.56, distance);
        vec3 sky = mix(vec3(0.72, 0.82, 0.83), vec3(0.93, 0.83, 0.7), smoothstep(0.35, 0.65, fbm(p * 0.004 + 300.0)));
        float rim = smoothstep(0.47, 0.54, distance) * splash;
        vec3 background = mix(paper, pigment(sky, 0.7 + 0.9 * pool + 0.5 * rim + 0.3 * tooth) * (paper / PAPER), splash * 0.62);

        vec3 result = mix(background, color * (0.97 + 0.05 * tooth), covered);
        gl_FragColor = vec4(mix(result, INK, clamp(ink, 0.0, 1.0)), 1.0);
      }
    `,
  })
  readonly #quad = new FullScreenQuad(this.#picture)

  constructor(renderer: THREE.WebGLRenderer) {
    this.#renderer = renderer
    const noise = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: FULL_SCREEN, fragmentShader: NOISE_TEXTURE }))
    renderer.setRenderTarget(this.#noise)
    noise.render(renderer)
    renderer.setRenderTarget(null)
    noise.material.dispose()
  }

  /** pixelsPerUnit is how big one unit of the scene is on screen. Smaller drawings get a finer pen. */
  setSize(width: number, height: number, pixelRatio: number, pixelsPerUnit: number): void {
    // Lines need two samples per pixel, even on a plain screen.
    const detail = Math.max(2, pixelRatio)
    this.#shape.setSize(width * detail, height * detail)
    this.#light.setSize(width * pixelRatio, height * pixelRatio)
    this.#picture.uniforms.uSize!.value.set(width, height)
    this.#picture.uniforms.uPen!.value = THREE.MathUtils.clamp(pixelsPerUnit / 64, 0.55, 1.4)
  }

  /** The point on screen, from 0 to 1, that the background wash spreads from. */
  setCentre(x: number, y: number): void {
    this.#picture.uniforms.uCentre!.value.set(x, y)
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    const renderer = this.#renderer
    renderer.setClearColor(0x000000, 0)
    renderer.setRenderTarget(this.#shape)
    renderer.clear()
    renderer.render(scene, camera)

    scene.overrideMaterial = this.#white
    renderer.setClearColor(0xffffff, 1)
    renderer.setRenderTarget(this.#light)
    renderer.clear()
    renderer.render(scene, camera)
    scene.overrideMaterial = null

    renderer.setRenderTarget(null)
    this.#quad.render(renderer)
  }
}
