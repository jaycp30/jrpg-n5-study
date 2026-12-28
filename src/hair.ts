import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const HAIR_STYLES = ['tousled', 'parted', 'swept', 'bob', 'long', 'ponytail', 'bun'] as const
export type HairStyle = (typeof HAIR_STYLES)[number]

/** Half the size of the skull, whose middle is at 0. */
export const SKULL = new THREE.Vector3(0.36, 0.342, 0.3456)
const CAP_RADIUS = 0.4
const CAP_MIDDLE = new THREE.Vector3(0, 0.08, -0.11)
/** Where a ponytail and a bun are tied. */
export const TAIL_KNOT = new THREE.Vector3(0.12, 0.24, -0.48)
const BUN = new THREE.Vector3(0.06, 0.4, -0.4)

interface Lock {
  path: THREE.Vector3[]
  width: number
  /** Width at the root, as a part of the full width. */
  root?: number
}

const RINGS = 14
const SIDES = 10

/**
 * A place on the hair. Around: 0 is the front and 90 the person's left. Up: 0 is level with the forehead and 90 the top.
 * Lift is the distance from the head.
 */
function on(around: number, up: number, lift = 0.01): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(around)
  const u = THREE.MathUtils.degToRad(up)
  const direction = new THREE.Vector3(Math.sin(a) * Math.cos(u), Math.sin(u), Math.cos(a) * Math.cos(u))
  // The distance to the skull in this direction, because the forehead sticks out of the cap.
  const from = CAP_MIDDLE.clone().divide(SKULL)
  const along = direction.clone().divide(SKULL)
  const half = from.dot(along) / along.lengthSq()
  const toSkull = -half + Math.sqrt(Math.max(0, half ** 2 - (from.lengthSq() - 1) / along.lengthSq()))
  return direction.multiplyScalar(Math.max(CAP_RADIUS, toSkull) + lift).add(CAP_MIDDLE)
}

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step)

function both(locks: Lock[]): Lock[] {
  const mirrored = locks.map(({ path, ...rest }) => ({ ...rest, path: path.map(({ x, y, z }) => at(-x, y, z)) }))
  return [...locks, ...mirrored]
}

/** A flat lock that lies on the head and ends in a point. */
function lockGeometry({ path, width, root = 0.5 }: Lock): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(path)
  const points: number[] = []
  const faces: number[] = []
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const along = ring / RINGS
    const middle = curve.getPoint(along)
    const forward = curve.getTangent(along)
    const outward = middle.clone().sub(CAP_MIDDLE)
    // Hair that hangs below the head faces sideways, not down.
    if (outward.y < 0) outward.y = 0
    outward.addScaledVector(forward, -outward.dot(forward)).normalize()
    const sideways = forward.clone().cross(outward)
    const size = along < 0.4 ? THREE.MathUtils.lerp(root, 1, Math.sin((along / 0.4) * (Math.PI / 2))) : Math.max(0.01, 1 - ((along - 0.4) / 0.6) ** 1.9)
    for (let side = 0; side < SIDES; side += 1) {
      const angle = (side / SIDES) * Math.PI * 2
      const point = middle.clone().addScaledVector(sideways, (Math.cos(angle) * size * width) / 2).addScaledVector(outward, Math.sin(angle) * size * width * 0.2)
      points.push(...point.toArray())
      if (ring === RINGS) continue
      const a = ring * SIDES + side
      const b = ring * SIDES + ((side + 1) % SIDES)
      faces.push(a, a + SIDES, b, b, a + SIDES, b + SIDES)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

function sphere(radius: number, middle: THREE.Vector3): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(radius, 36, 28).translate(...middle.toArray())
  geometry.deleteAttribute('uv')
  return geometry
}

/** Locks from the crown down to the neck, all around the back. */
const backOfHead = (tip: number, lift: number, twist = 8): Lock[] =>
  range(70, 290, 27.5).map((around, index) => ({
    path: [on(around, 78, 0), on(around, 42, 0.02), on(around + twist / 2, 2, 0.02), on(around + twist, tip - (index % 2) * 7, lift)],
    width: 0.24,
  }))

const LOCKS: Record<HairStyle, () => Lock[]> = {
  tousled: () => [
    ...range(75, 285, 30).flatMap((around, index) => [
      { path: [on(around, 80, 0), on(around + 4, 48, 0.03), on(around + 12, 22, 0.05), on(around + 26, 12 - (index % 2) * 12, 0.17)], width: 0.23 },
      { path: [on(around + 14, 40, 0), on(around + 16, 5, 0.02), on(around + 20, -18, 0.03), on(around + 32, -34, 0.11)], width: 0.19 },
    ]),
    { path: [on(-10, 82, 0), on(-38, 52, 0.04), on(-56, 26, 0.05), on(-74, 10, 0.15)], width: 0.21 },
    { path: [on(-5, 78, 0), on(-24, 48, 0.04), on(-32, 20, 0.03), on(-40, -3, 0.03)], width: 0.2 },
    { path: [on(0, 76, 0), on(-8, 46, 0.045), on(-10, 20, 0.035), on(-17, 1, 0.03)], width: 0.18 },
    { path: [on(5, 76, 0), on(10, 46, 0.045), on(10, 22, 0.035), on(3, 5, 0.03)], width: 0.17 },
    { path: [on(8, 78, 0), on(28, 48, 0.04), on(32, 22, 0.035), on(26, 0, 0.03)], width: 0.2 },
    { path: [on(10, 82, 0), on(46, 52, 0.04), on(56, 26, 0.05), on(70, 8, 0.14)], width: 0.21 },
    { path: [on(150, 76, 0), on(60, 84, 0.06), on(30, 76, 0.13), on(10, 72, 0.21)], width: 0.15 },
    { path: [on(190, 72, 0), on(250, 80, 0.06), on(290, 70, 0.11), on(302, 62, 0.18)], width: 0.15 },
    ...both([{ path: [on(74, 35, 0), on(74, 5, 0.01), on(72, -18, 0.01), on(66, -34, 0.01)], width: 0.12 }]),
  ],
  parted: () => [
    ...backOfHead(-30, 0.04, 14),
    { path: [on(20, 66, 0), on(-8, 46, 0.05), on(-34, 26, 0.045), on(-52, -4, 0.05)], width: 0.24 },
    { path: [on(20, 60, 0), on(0, 38, 0.045), on(-18, 22, 0.035), on(-34, 2, 0.03)], width: 0.18 },
    { path: [on(18, 74, 0), on(-30, 56, 0.045), on(-62, 28, 0.04), on(-78, -4, 0.06)], width: 0.24 },
    { path: [on(22, 62, 0), on(36, 42, 0.05), on(46, 22, 0.045), on(56, -6, 0.05)], width: 0.23 },
    { path: [on(22, 74, 0), on(52, 54, 0.04), on(70, 28, 0.04), on(80, -4, 0.06)], width: 0.24 },
    ...both([{ path: [on(76, 30, 0), on(76, 4, 0.01), on(74, -16, 0.01), on(68, -30, 0.01)], width: 0.11 }]),
  ],
  swept: () => [
    ...[-48, -29, -10, 10, 29, 48].map((around) => ({
      path: [on(around, 13, -0.02), on(around * 1.02, 38, 0.05), on(around * 1.5, 76, 0.035), on(180 - around, 58, 0.04), on(180 - around * 0.8, 26, 0.035)],
      width: 0.21,
      root: 0.75,
    })),
    ...range(120, 240, 24).map((around, index) => ({ path: [on(around, 70, 0), on(around, 38, 0.02), on(around, 4, 0.01), on(around, -30 - (index % 2) * 6, 0.02)], width: 0.24 })),
    ...both([
      { path: [on(54, 27, -0.015), on(80, 48, 0.045), on(112, 48, 0.045), on(152, 36, 0.05)], width: 0.27, root: 0.75 },
      { path: [on(60, 12, -0.015), on(82, 24, 0.035), on(115, 22, 0.035), on(152, 10, 0.045)], width: 0.26, root: 0.75 },
      { path: [on(72, 2, -0.01), on(95, 0, 0.025), on(120, -5, 0.025), on(150, -16, 0.035)], width: 0.24, root: 0.7 },
      { path: [on(74, 14, 0), on(78, 0, 0.01), on(78, -14, 0.01), on(74, -28, 0.01)], width: 0.13 },
    ]),
  ],
  bob: () => [...fringe(), ...hanging(-0.3, 0.02)],
  long: () => [...fringe(), ...hanging(-0.74, 0.07)],
  ponytail: () => [
    ...gatheredAt(TAIL_KNOT),
    ...partedFringe(),
    ...[-0.11, -0.04, 0.04, 0.11].map((x, index) => ({
      path: [TAIL_KNOT.clone(), TAIL_KNOT.clone().add(at(x + 0.05, 0.04, -0.13)), TAIL_KNOT.clone().add(at(x * 1.4 + 0.12, -0.2, -0.17)), TAIL_KNOT.clone().add(at(x * 1.7 + 0.2, -0.5 + (index % 2) * 0.09, -0.08 - index * 0.02))],
      width: 0.19,
    })),
  ],
  bun: () => [
    ...gatheredAt(BUN),
    ...partedFringe(),
    ...range(0, 300, 60).map((angle) => {
      const turn = (degrees: number, radius: number, back: number) => {
        const radians = THREE.MathUtils.degToRad(angle + degrees)
        return BUN.clone().add(at(Math.cos(radians) * radius, Math.sin(radians) * radius + 0.04, back))
      }
      return { path: [turn(0, 0.06, -0.12), turn(35, 0.14, -0.08), turn(75, 0.17, 0), turn(115, 0.19, 0.05)], width: 0.14 }
    }),
  ],
}

/** A soft, almost straight fringe. */
const fringe = (): Lock[] =>
  [-50, -31, -12, 7, 26, 46].map((around, index) => ({
    path: [on(around * 0.4, 78, 0), on(around * 0.9, 46, 0.035), on(around, 20, 0.03), on(around + (index < 3 ? -4 : 4), 1 + (index % 2) * 4, 0.025)],
    width: 0.2,
  }))

/** Hair down to a height, with two strands in front of the ears. */
const hanging = (bottom: number, lift: number): Lock[] => [
  ...range(82, 278, 24.5).map((around, index) => {
    const edge = on(around, 0, 0.03)
    return {
      path: [on(around, 76, 0), on(around, 40, 0.02), edge, at(edge.x * 1.02, bottom * 0.55, edge.z - lift), at(edge.x * 0.86, bottom - (index % 2) * 0.05, edge.z * 0.9 - lift)],
      width: 0.27,
    }
  }),
  ...both([{ path: [on(40, 70, 0), on(62, 42, 0.03), on(68, 8, 0.03), at(0.385, Math.max(bottom, -0.4) * 0.6, 0.06), at(0.33, Math.max(bottom, -0.4) - 0.02, 0.1)], width: 0.18 }]),
]

/** A middle parting, with long thin strands beside the face. */
const partedFringe = (): Lock[] => [
  { path: [on(8, 72, 0), on(-10, 46, 0.04), on(-26, 26, 0.035), on(-42, 0, 0.03)], width: 0.21 },
  { path: [on(8, 66, 0), on(0, 42, 0.04), on(-8, 24, 0.03), on(-20, 6, 0.025)], width: 0.16 },
  { path: [on(8, 70, 0), on(24, 46, 0.04), on(36, 26, 0.035), on(48, 0, 0.03)], width: 0.21 },
  ...both([{ path: [on(26, 66, 0), on(56, 40, 0.035), on(65, 8, 0.03), at(0.37, -0.14, 0.12), at(0.32, -0.32, 0.15)], width: 0.13 }]),
]

/** Hair pulled back from the face to a knot. */
const gatheredAt = (knot: THREE.Vector3): Lock[] =>
  both([
    { path: [on(20, 58, -0.01), on(50, 70, 0.02), on(130, 66, 0.025), knot.clone()], width: 0.25, root: 0.7 },
    { path: [on(52, 36, -0.01), on(78, 40, 0.025), on(118, 38, 0.025), knot.clone()], width: 0.25, root: 0.7 },
    { path: [on(76, 10, -0.01), on(98, 14, 0.02), on(130, 20, 0.02), knot.clone()], width: 0.24, root: 0.6 },
    { path: [on(110, -24, -0.01), on(128, -12, 0.02), on(152, 6, 0.02), knot.clone()], width: 0.24, root: 0.6 },
    { path: [on(152, -36, -0.01), on(160, -18, 0.02), on(170, 2, 0.02), knot.clone()], width: 0.24, root: 0.6 },
  ])

/** All the hair of one style as one shape, for a head whose middle is at 0. */
export function hairGeometry(style: HairStyle): THREE.BufferGeometry {
  const shapes = [sphere(CAP_RADIUS, CAP_MIDDLE), ...LOCKS[style]().map(lockGeometry)]
  if (style === 'bun') shapes.push(sphere(0.16, BUN.clone().add(at(0, 0.04, -0.02))))
  return mergeGeometries(shapes)
}

export const showsEars = (style: HairStyle) => style !== 'bob' && style !== 'long'
