import * as THREE from 'three'
import { FACES, Leaves, type Face } from './acting.ts'
import { leafyGeometry } from './foliage.ts'
import { hairGeometry, showsEars, SKULL, TAIL_KNOT, type HairStyle } from './hair.ts'
import { nextId, paint, type Pattern } from './ink-wash.ts'

export type Vector = [x: number, y: number, z: number]
interface Look {
  pattern?: Pattern
  scale?: number
  drawing?: THREE.Texture
  solidInk?: boolean
  id?: number
  glow?: number
}

export const SIGN = 0xf7ecd2
export const CREAM = 0xf6ecd4
export const TIMBER = 0x8c6145
export const DARK_WOOD = 0x6b4836
const LEAF = 0x7f9f62
const BARK = 0x7a5a45
const GLASS = 0x9fc4c4

export function part(geometry: THREE.BufferGeometry, color: number, position: Vector = [0, 0, 0], look: Look = {}): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, paint({ color, ...look, along: longestSide(geometry) }))
  mesh.position.set(...position)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** Wood grain runs this way: 0 is x, 1 is y and 2 is z. */
function longestSide(geometry: THREE.BufferGeometry): number {
  geometry.computeBoundingBox()
  const sides = geometry.boundingBox!.getSize(new THREE.Vector3()).toArray()
  // A round table top is not exactly as wide as it is deep.
  return sides.findIndex((side) => side > Math.max(...sides) * 0.98)
}

/** The position is the centre of the base. */
export const box = (size: Vector, color: number, [x, y, z]: Vector = [0, 0, 0], look?: Look) =>
  part(new THREE.BoxGeometry(...size), color, [x, y + size[1] / 2, z], look)

export const rod = (top: number, bottom: number, height: number, color: number, [x, y, z]: Vector = [0, 0, 0], look?: Look) =>
  part(new THREE.CylinderGeometry(top, bottom, height, 28), color, [x, y + height / 2, z], look)

export const ball = (radius: number, color: number, position: Vector, look?: Look) =>
  part(new THREE.SphereGeometry(radius, 32, 24), color, position, look)

/** A flat piece of ground. The y of the shape becomes z. */
export function ground(shape: THREE.Shape, top: number, thickness: number, color: number, look: Look = {}): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 32 }).rotateX(Math.PI / 2)
  // Grass uses the pattern of leaves, which reads the lightness of each leaf from here.
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, 0.5, 0)
  return part(geometry, color, [0, top, 0], look)
}

/** Shines on the things around it at night. Red, because the ink wash tells lamps from the sun by their colour. */
export function lamplight(position: Vector, strength: number, reach: number): THREE.PointLight {
  const light = new THREE.PointLight(0xff0000, strength, reach, 1.6)
  light.position.set(...position)
  return light
}

export function group(...children: THREE.Object3D[]): THREE.Group {
  const result = new THREE.Group()
  result.add(...children)
  return result
}

export function bush(radius: number, position: Vector, color = LEAF, id = nextId(), flatness = 1): THREE.Mesh {
  return part(leafyGeometry(radius, position, flatness), color, position, { pattern: 'leaves', scale: 0.17, id })
}

/** Text drawn on a sign or a menu board. */
export function lettering(lines: string[], width: number, height: number, size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, width, height)
  context.fillStyle = '#000'
  context.font = `600 ${size}px "Klee One"`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  lines.forEach((text, index) => context.fillText(text, width / 2, (height * (index + 0.5)) / lines.length))
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

/** With glow, someone switches on the light behind the window at night. */
export function windowFrame(width: number, height: number, panes: number, glow = 0): THREE.Group {
  return group(box([width, height, 0.06], GLASS, [0, 0, 0], { glow }), windowBars(width, height, panes))
}

/** A window without glass, to look through. */
export function windowBars(width: number, height: number, panes: number): THREE.Group {
  const frame = group(
    box([width + 0.2, 0.1, 0.16], TIMBER, [0, -0.1, 0.02]),
    box([width + 0.2, 0.1, 0.16], TIMBER, [0, height, 0.02]),
    box([width, 0.05, 0.1], TIMBER, [0, height * 0.55, 0.02]),
  )
  for (let i = 0; i <= panes; i += 1) {
    const isSide = i === 0 || i === panes
    frame.add(box([isSide ? 0.1 : 0.05, height, 0.12], TIMBER, [(i / panes - 0.5) * width, 0, 0.02]))
  }
  return frame
}

function flowerBox(width: number): THREE.Group {
  const flowers = group(box([width, 0.22, 0.26], TIMBER, [0, 0, 0], { pattern: 'grain' }))
  const leaves = nextId()
  for (let i = 0; i < 6; i += 1) {
    const x = (i / 5 - 0.5) * (width - 0.25)
    flowers.add(
      bush(0.15, [x, 0.27, 0.02], LEAF, leaves),
      ball(0.055, [0xd9705f, 0xf0c25c, 0xe79aa0][i % 3]!, [x + 0.05, 0.39, 0.1]),
      ball(0.045, [0xf0c25c, 0xe79aa0, 0xd9705f][i % 3]!, [x - 0.07, 0.31, 0.17]),
    )
  }
  return flowers
}

interface Building {
  wall: number
  wallPattern?: Look
  timber: number
  roof: number
  roofPattern: Look
  door: number
  /** The pointed end of the roof faces the street. */
  gableInFront?: boolean
  /** Which end wall the camera sees: 1 is the right one, -1 the left one. */
  side: 1 | -1
}

const WIDTH = 4.2
const DEPTH = 3.4
const WALL_TOP = 2.77

/** A building with a door and a window. The front faces +z. */
function makeBuilding({ wall, wallPattern, timber, roof, roofPattern, door, gableInFront = false, side }: Building): THREE.Group {
  const grain: Look = { pattern: 'grain' }
  const building = group(
    box([WIDTH + 0.2, 0.32, DEPTH + 0.2], 0xc6bca8, [0, 0, 0], { pattern: 'stones', scale: 0.36 }),
    box([WIDTH, 2.45, DEPTH], wall, [0, 0.32, 0], wallPattern),
    box([WIDTH + 0.2, 0.16, 0.14], timber, [0, 2.68, 1.72], grain),
    box([0.14, 0.16, DEPTH + 0.1], timber, [side * 2.13, 2.68, 0], grain),
  )
  for (const x of [-2.1, -0.02, 2.1]) building.add(box([0.16, 2.45, 0.1], timber, [x, 0.32, 1.72], grain))
  for (const z of [-1.6, 0, 1.64]) building.add(box([0.1, 2.45, 0.16], timber, [side * 2.12, 0.32, z], grain))

  const top = makeRoof(gableInFront ? WIDTH : DEPTH, gableInFront ? DEPTH : WIDTH, { wall, wallPattern, timber, roof, roofPattern })
  top.position.y = WALL_TOP
  if (gableInFront) top.rotation.y = Math.PI / 2
  building.add(top)

  building.add(
    box([1.16, 2.02, 0.1], DARK_WOOD, [1.08, 0.32, 1.72]),
    box([0.96, 1.9, 0.1], door, [1.08, 0.32, 1.76], { pattern: 'planks', scale: 0.24 }),
    box([0.6, 0.72, 0.1], 0xf3d38b, [1.08, 1.3, 1.79], { glow: 1 }),
    box([0.04, 0.72, 0.1], DARK_WOOD, [1.08, 1.3, 1.82]),
    box([0.6, 0.04, 0.1], DARK_WOOD, [1.08, 1.64, 1.82]),
    ball(0.05, 0xd8a24a, [0.72, 1.12, 1.86]),
    box([1.4, 0.16, 0.6], 0xbab09d, [1.08, 0, 2.05]),
  )
  const front = windowFrame(1.6, 1.15, 3, 1)
  front.position.set(-1.05, 1.02, 1.72)
  const end = windowFrame(0.9, 1, 2, 0.8)
  end.position.set(side * 2.13, 1.12, 0.78)
  end.rotation.y = (side * Math.PI) / 2
  building.add(front, end, lamplight([0.3, 2.3, 4.3], 9, 6))
  for (const z of [0.12, 1.44]) building.add(box([0.08, 1.1, 0.34], door, [side * 2.16, 1.08, z], { pattern: 'planks', scale: 0.11 }))
  return building
}

/** The ridge runs along x. */
function makeRoof(span: number, length: number, look: Pick<Building, 'wall' | 'wallPattern' | 'timber' | 'roof' | 'roofPattern'>): THREE.Group {
  const rise = span * 0.36
  const pitch = Math.atan2(rise, span / 2)
  const slope = Math.hypot(rise, span / 2) + 0.46

  const gable = new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)])
  const loft = part(new THREE.ExtrudeGeometry(gable, { depth: length, bevelEnabled: false }), look.wall, [-length / 2, 0, 0], look.wallPattern)
  loft.rotation.y = Math.PI / 2
  const roof = group(loft)
  for (const end of [-1, 1]) roof.add(box([0.1, rise - 0.1, 0.14], look.timber, [(end * length) / 2, 0, 0], { pattern: 'grain' }))
  for (const front of [-1, 1]) {
    const tiles = part(
      new THREE.BoxGeometry(length + 0.7, slope, 0.14),
      look.roof,
      [0, rise - (slope / 2) * Math.sin(pitch) + 0.06, front * ((slope / 2) * Math.cos(pitch) + 0.03)],
      look.roofPattern,
    )
    tiles.rotation.x = front * (pitch - Math.PI / 2)
    roof.add(tiles)
  }
  const ridge = rod(0.12, 0.12, length + 0.8, new THREE.Color(look.roof).multiplyScalar(0.7).getHex())
  ridge.rotation.z = Math.PI / 2
  ridge.position.set(0, rise + 0.1, 0)
  roof.add(ridge)
  return roof
}

/** A striped awning over the front window. */
function makeAwning(color: number): THREE.Group {
  const awning = new THREE.Group()
  for (let i = 0; i < 9; i += 1) {
    const stripe = i % 2 ? CREAM : color
    const flap = rod(0.117, 0.117, 0.04, stripe, [(i - 4) * 0.235, -0.02, 0.53])
    flap.rotation.x = Math.PI / 2
    awning.add(box([0.235, 0.05, 1.05], stripe, [(i - 4) * 0.235, 0, 0]), flap)
  }
  awning.position.set(-1.05, 2.3, 2.12)
  awning.rotation.x = 0.42
  return awning
}

function makeSign(text: string, width: number, position: Vector): THREE.Group {
  const sign = group(
    box([width + 0.2, 0.76, 0.12], TIMBER),
    part(new THREE.PlaneGeometry(width, 0.6), SIGN, [0, 0.38, 0.07], { drawing: lettering([text], width * 320, 192, 160) }),
  )
  sign.position.set(...position)
  return sign
}

function makeFlowerBox(): THREE.Group {
  const flowers = flowerBox(1.6)
  flowers.position.set(-1.05, 0.72, 1.93)
  return flowers
}

function makeChimney([x, y, z]: Vector): THREE.Group {
  return group(
    box([0.62, 1.25, 0.62], 0xb8705a, [x, y, z], { pattern: 'bricks', scale: 0.13 }),
    box([0.76, 0.12, 0.76], 0xa4604c, [x, y + 1.25, z]),
  )
}

export function makeCafe(): THREE.Group {
  const cafe = makeBuilding({
    wall: 0xf1e1c0,
    timber: TIMBER,
    roof: 0x5e8580,
    roofPattern: { pattern: 'tiles', scale: 0.3 },
    door: 0x5f8f70,
    side: -1,
  })
  cafe.add(makeAwning(0x5f8f70), makeFlowerBox(), makeSign('カフェ', 1.6, [1, 2.42, 2.26]), makeChimney([1.2, 3.35, -0.75]))
  const ivy = nextId()
  for (const [y, z, size] of [[0.4, -1.5, 0.36], [0.85, -1.36, 0.33], [1.3, -1.5, 0.3], [1.7, -1.3, 0.27], [2.1, -1.45, 0.24], [0.45, -1, 0.28], [1, -0.95, 0.2]] as Vector[]) {
    const clump = bush(size, [-2.14, y, z], 0x6f9058, ivy)
    clump.scale.x = 0.45
    cafe.add(clump)
  }
  return cafe
}

export function makeStationery(): THREE.Group {
  const shop = makeBuilding({
    wall: 0xb9c3bd,
    wallPattern: { pattern: 'planks', scale: 0.3 },
    timber: 0x5d5148,
    roof: 0x66788a,
    roofPattern: { pattern: 'bricks', scale: 0.27 },
    door: 0x4f6b7e,
    gableInFront: true,
    side: 1,
  })
  const pencil = group(rod(0.13, 0.13, 1.9, 0xeabb48), rod(0.13, 0.13, 0.12, 0xb9b3a8, [0, -0.12, 0]), rod(0.13, 0.13, 0.2, 0xdf8f8a, [0, -0.32, 0]), rod(0.05, 0.13, 0.24, 0xf0d5a8, [0, 1.9, 0]), rod(0.005, 0.05, 0.1, 0x3b2c2a, [0, 2.14, 0]))
  pencil.rotation.z = -Math.PI / 2
  pencil.position.set(-0.95, 3.6, 1.95)
  shop.add(makeAwning(0xe0b354), makeSign('ぶんぼうぐ', 2.5, [0, 2.6, 1.84]), pencil)
  return shop
}

export function makeSweets(): THREE.Group {
  const shop = makeBuilding({
    wall: 0xf6dcd0,
    timber: 0xa8705c,
    roof: 0xb9696b,
    roofPattern: { pattern: 'tiles', scale: 0.3 },
    door: 0xc9807d,
    gableInFront: true,
    side: 1,
  })
  const cake = makeCake()
  cake.scale.setScalar(1.6)
  cake.position.set(0, 3.5, 1.68)
  shop.add(makeAwning(0xd98f8f), makeFlowerBox(), makeSign('おかし', 1.7, [0, 2.6, 1.84]), cake)
  return shop
}

/** The shop with no name, where the woman waits. */
export function makePlainShop(): THREE.Group {
  const shop = makeBuilding({
    wall: 0xead3a4,
    timber: 0x7a5442,
    roof: 0xa8694f,
    roofPattern: { pattern: 'tiles', scale: 0.34 },
    door: 0x8f6b4e,
    side: 1,
  })
  shop.add(makeFlowerBox(), makeChimney([-1.1, 3.35, -0.75]))
  return shop
}

function makeCake(): THREE.Group {
  return group(
    box([0.44, 0.09, 0.34], 0xe9c07f),
    box([0.45, 0.04, 0.35], 0xe08f8f, [0, 0.09, 0]),
    box([0.44, 0.08, 0.34], 0xe9c07f, [0, 0.13, 0]),
    box([0.46, 0.07, 0.36], 0xfffaf0, [0, 0.21, 0]),
    ball(0.07, 0xd2473f, [0, 0.33, 0]),
  )
}

export function makeLampPost(): THREE.Group {
  const iron = 0x4d5653
  return group(
    rod(0.16, 0.2, 0.3, iron),
    rod(0.05, 0.07, 2.9, iron, [0, 0.3, 0]),
    box([0.34, 0.06, 0.34], iron, [0, 3.2, 0]),
    box([0.28, 0.42, 0.28], 0xf8cf72, [0, 3.26, 0], { glow: 1 }),
    part(new THREE.ConeGeometry(0.32, 0.26, 4).rotateY(Math.PI / 4), iron, [0, 3.81, 0]),
    lamplight([0, 3.1, 0.1], 14, 8),
  )
}

export function makeCrate(): THREE.Mesh {
  return box([0.62, 0.5, 0.5], 0xb98457, [0, 0, 0], { pattern: 'planks', scale: 0.16 })
}

export function makeCup(): THREE.Group {
  const handle = part(new THREE.TorusGeometry(0.055, 0.016, 10, 20), 0xfdf6e6, [0.13, 0.09, 0])
  return group(rod(0.17, 0.17, 0.02, 0xfdf6e6), rod(0.11, 0.075, 0.15, 0xfdf6e6, [0, 0.02, 0]), rod(0.09, 0.09, 0.01, 0x6a4330, [0, 0.166, 0]), handle)
}

export function stool([x, y, z]: Vector): THREE.Group {
  const seat = group(rod(0.27, 0.27, 0.08, 0xb98457, [0, 0.46, 0], { pattern: 'grain' }))
  for (const angle of [0.6, 2.7, 4.8]) {
    const leg = rod(0.03, 0.03, 0.5, DARK_WOOD, [Math.cos(angle) * 0.17, -0.02, Math.sin(angle) * 0.17])
    leg.rotation.set(-Math.sin(angle) * 0.14, 0, Math.cos(angle) * 0.14)
    seat.add(leg)
  }
  seat.position.set(x, y, z)
  return seat
}

export function makeTable(): THREE.Group {
  const cup = makeCup()
  cup.position.set(0.08, 0.82, 0.1)
  return group(
    rod(0.32, 0.36, 0.06, DARK_WOOD),
    rod(0.05, 0.06, 0.72, DARK_WOOD, [0, 0.04, 0]),
    rod(0.62, 0.62, 0.07, 0xb98457, [0, 0.75, 0], { pattern: 'grain' }),
    cup,
    stool([-0.92, 0, 0.35]),
    stool([0.55, 0, 0.88]),
  )
}

/** A piece of a trunk or branch between two points. */
function branch(from: Vector, to: Vector, thick: number, thin: number, id: number): THREE.Mesh {
  const start = new THREE.Vector3(...from)
  const way = new THREE.Vector3(...to).sub(start)
  const piece = part(new THREE.CylinderGeometry(thin, thick, way.length(), 14), BARK, start.clone().addScaledVector(way, 0.5).toArray(), { pattern: 'grain', id })
  piece.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())
  return piece
}

/** Each clump of leaves sits on its own branch, with gaps to see the branches through. */
const CLUMPS: { at: Vector; radius: number; color: number }[] = [
  { at: [-0.1, 2.45, -0.62], radius: 0.56, color: 0x6f9058 },
  { at: [-0.86, 2.2, 0.12], radius: 0.52, color: 0x7c9c5d },
  { at: [0.84, 2.42, -0.08], radius: 0.55, color: 0x7c9c5d },
  { at: [0.3, 1.98, 0.66], radius: 0.42, color: 0x88a765 },
  { at: [0, 3.02, 0.02], radius: 0.62, color: 0x97b56f },
]

export function makeTree(): THREE.Group {
  const bark = nextId()
  const fork: Vector = [0.04, 1.2, 0.02]
  return group(
    branch([-0.04, 0, 0], [0.07, 0.62, 0], 0.2, 0.13, bark),
    branch([0.07, 0.6, 0], fork, 0.13, 0.11, bark),
    ...CLUMPS.map(({ at }) => branch(fork, at, 0.085, 0.035, bark)),
    new Leaves(CLUMPS.map(({ at, radius, color }) => bush(radius, at, color, nextId(), 0.8))),
  )
}

/** Plants outside move in the wind. */
export function makePot(size: number, color: number, plant: number, [x, y, z]: Vector, isOutside = false): THREE.Group {
  const leaves = bush(0.27 * size, [0, 0.46 * size, 0], plant)
  const pot = group(rod(0.2 * size, 0.14 * size, 0.3 * size, color), isOutside ? new Leaves([leaves]) : leaves)
  pot.position.set(x, y, z)
  return pot
}

/** Has a little roof and a bucket. The base is round, with one step. */
export function makeWell(): THREE.Group {
  const stone = 0xb9b0a0
  const well = group(
    rod(1.5, 1.5, 0.14, 0xd3c4a4, [0, 0, 0], { pattern: 'stones', scale: 0.42 }),
    part(lathe([[0.52, 0.5], [0.52, 0.86], [0.74, 0.86], [0.74, 0.74], [0.66, 0.74], [0.68, 0.14]]), stone, [0, 0, 0], { pattern: 'bricks', scale: 0.15 }),
    rod(0.52, 0.52, 0.02, 0x7fa9b8, [0, 0.66, 0]),
  )
  for (const x of [-0.63, 0.63]) well.add(box([0.12, 1.5, 0.12], TIMBER, [x, 0.8, 0], { pattern: 'grain' }))
  const axle = rod(0.05, 0.05, 1.5, DARK_WOOD)
  axle.rotation.z = Math.PI / 2
  axle.position.set(0, 1.85, 0)
  well.add(axle, rod(0.012, 0.012, 0.5, DARK_WOOD, [0, 1.35, 0]), rod(0.15, 0.12, 0.24, 0xb98457, [0, 1.12, 0], { pattern: 'planks', scale: 0.09 }))
  for (const side of [-1, 1]) {
    const slope = part(new THREE.BoxGeometry(1.7, 0.72, 0.07), 0xa8694f, [0, 2.4, side * 0.27], { pattern: 'tiles', scale: 0.2 })
    slope.rotation.x = side * (0.65 - Math.PI / 2)
    well.add(slope)
  }
  return well
}

export function makeMenuBoard(): THREE.Group {
  const board = group(
    box([0.7, 1, 0.06], DARK_WOOD),
    part(new THREE.PlaneGeometry(0.58, 0.84), 0xf4e6c8, [0, 0.52, 0.04], { drawing: lettering(['コーヒー', 'おちゃ', 'ケーキ'], 256, 370, 58) }),
  )
  board.rotation.set(-0.16, 0, 0)
  return board
}

const HEAD = new THREE.SphereGeometry(1, 36, 28).scale(...SKULL.toArray())

/** An oval painted on the front of the head. A curve above 0 bends the ends up, a slope above 0 lifts the right end. */
function onFace(x: number, y: number, width: number, height: number, color: number, look: Look, curve = 0, slope = 0): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(1, 24)
  const points = geometry.getAttribute('position')
  for (let i = 0; i < points.count; i += 1) {
    const px = x + points.getX(i) * width
    const py = y + points.getY(i) * height + curve * (px - x) ** 2 + slope * (px - x)
    const pz = 0.3456 * Math.sqrt(1 - (px / 0.36) ** 2 - (py / 0.342) ** 2)
    points.setXYZ(i, px, py, pz + 0.004)
    geometry.getAttribute('normal').setXYZ(i, ...new THREE.Vector3(px / 0.1296, py / 0.117, pz / 0.1194).normalize().toArray())
  }
  return part(geometry, color, [0, 0, 0], look)
}

export interface Appearance {
  clothes: number
  apron?: number
  hair: number
  hairStyle: HairStyle
  moustache?: boolean
  /** Held in both hands. The origin is the bottom, in the middle. */
  holding?: THREE.Object3D
}

const SKIN = 0xf6d3b1
const FACE_INK = 0x33272a
const RIBBON = 0xb8473c

const lathe = (outline: [number, number][], ...angles: [start: number, length: number] | []) =>
  new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 32, ...angles)

/** A person facing +z, about 1.9 tall. */
export function makePerson({ clothes, apron, hair, hairStyle, moustache = false, holding }: Appearance): THREE.Group {
  const person = group(
    part(lathe([[0.3, 0.32], [0.29, 0.5], [0.23, 0.8], [0.2, 1.02], [0.1, 1.12], [0, 1.13]]), clothes),
    rod(0.09, 0.1, 0.12, SKIN, [0, 1.04, 0]),
  )
  if (apron !== undefined) person.add(part(lathe([[0.335, 0.26], [0.315, 0.5], [0.25, 0.8], [0.225, 0.95]], -1.15, 2.3), apron))
  for (const side of [-1, 1]) {
    const upper = part(new THREE.CapsuleGeometry(0.07, 0.24, 8, 16), clothes, [side * 0.05, -0.12, 0.03])
    upper.rotation.set(-0.35, 0, side * 0.35)
    const lower = part(new THREE.CapsuleGeometry(0.058, 0.2, 8, 16), clothes, [side * 0.03, -0.24, 0.22])
    lower.rotation.set(-1.45, 0, side * -0.35)
    // Turns at the shoulder. With something in both hands, the arms have to stay where they are.
    const cuff = part(new THREE.CylinderGeometry(0.064, 0.07, 0.05, 20).rotateX(Math.PI / 2), clothes, [side * -0.02, -0.225, 0.345])
    const hand = makeHand(side)
    hand.position.set(side * -0.025, -0.222, 0.355)
    // The palms face each other, or up when they carry something.
    hand.rotation.set(-0.1, side * -0.3, holding ? side * 1.2 : side * 0.25)
    const arm = group(upper, lower, cuff, hand)
    arm.position.set(side * 0.22, 0.98, 0.03)
    if (!holding) arm.name = 'arm'
    person.add(
      arm,
      rod(0.085, 0.075, 0.32, 0x5b5560, [side * 0.12, 0.06, 0]),
      part(new THREE.SphereGeometry(0.11, 20, 14).scale(0.9, 0.6, 1.35), DARK_WOOD, [side * 0.12, 0.06, 0.04]),
    )
  }
  if (holding) {
    holding.position.set(0, 0.79, 0.48)
    person.add(holding)
  }

  const head = makeHead(hair, hairStyle, moustache)
  head.name = 'head'
  head.position.y = 1.4
  // Leans back a little, because the camera looks down.
  head.rotation.x = -0.24
  person.add(head)
  return person
}

/** A relaxed hand that points to +z, with the palm facing the middle of the body. */
function makeHand(side: number): THREE.Group {
  // The four fingers are one shape, because at this size a line between them would cover the hand.
  const mitten = new THREE.SphereGeometry(1, 24, 18).scale(0.048, 0.066, 0.1)
  const points = mitten.getAttribute('position')
  for (let i = 0; i < points.count; i += 1) {
    // The fingers curl in towards the palm.
    const reach = Math.max(0, points.getZ(i) + 0.02)
    points.setX(i, points.getX(i) - side * reach ** 2 * 4)
  }
  mitten.computeVertexNormals()
  const thumb = new THREE.SphereGeometry(1, 18, 14).scale(0.034, 0.034, 0.062).rotateX(-0.5).translate(side * -0.022, 0.052, 0.02)
  for (const shape of [mitten, thumb]) flattenShading(shape)
  return group(part(mitten, SKIN, [0, 0, 0.065]), part(thumb, SKIN, [0, 0, 0.065]))
}

/** The ink wash draws a line where a surface turns quickly, which would cover something as small as a thumb or an egg. */
export function flattenShading(geometry: THREE.BufferGeometry): void {
  const normals = geometry.getAttribute('normal')
  const normal = new THREE.Vector3()
  for (let i = 0; i < normals.count; i += 1) {
    normal.fromBufferAttribute(normals, i).multiplyScalar(0.3).add(new THREE.Vector3(0, 0.7, 0)).normalize()
    normals.setXYZ(i, ...normal.toArray())
  }
}

const MOUTHS: Record<Face, [y: number, width: number, height: number, curve: number]> = {
  calm: [-0.16, 0.055, 0.011, 9],
  happy: [-0.175, 0.085, 0.015, 7],
  sad: [-0.155, 0.055, 0.011, -9],
  surprised: [-0.175, 0.026, 0.034, 0],
}

function makeFace(face: Face, look: Look): THREE.Group {
  const [y, width, height, curve] = MOUTHS[face]
  const features = group(onFace(0, y, width, height, FACE_INK, look, curve))
  features.name = face
  features.visible = face === 'calm'
  for (const side of [-1, 1]) {
    if (face === 'happy') {
      features.add(onFace(side * 0.125, 0, 0.05, 0.013, FACE_INK, look, -14))
      continue
    }
    const size = face === 'surprised' ? 1.2 : 1
    const eye = onFace(side * 0.125, -0.02, 0.034 * size, 0.052 * size, FACE_INK, look)
    eye.name = 'eye'
    features.add(eye)
    if (face === 'sad') features.add(onFace(side * 0.13, 0.07, 0.048, 0.01, FACE_INK, look, 0, side * -0.45))
    if (face === 'surprised') features.add(onFace(side * 0.125, 0.08, 0.045, 0.01, FACE_INK, look, -9, side * -0.2))
  }
  return features
}

function makeHead(hair: number, hairStyle: HairStyle, moustache: boolean): THREE.Group {
  const skinId = nextId()
  const hairId = nextId()
  const onSkin = { id: skinId, solidInk: true }
  const head = group(
    part(HEAD.clone(), SKIN, [0, 0, 0], { id: skinId }),
    part(hairGeometry(hairStyle), hair, [0, 0, 0], { id: hairId }),
    ...FACES.map((face) => makeFace(face, onSkin)),
  )
  for (const side of [-1, 1]) {
    head.add(onFace(side * 0.215, -0.105, 0.052, 0.034, 0xeda28f, { id: skinId }))
    if (showsEars(hairStyle)) {
      const ear = part(new THREE.SphereGeometry(1, 18, 14).scale(0.032, 0.075, 0.052), SKIN, [side * 0.362, -0.045, 0.01])
      ear.rotation.set(-0.2, side * -0.45, 0)
      head.add(ear)
    }
    if (moustache) {
      const half = part(new THREE.SphereGeometry(0.08, 16, 12).scale(1.2, 0.5, 0.6), hair, [side * 0.07, -0.115, 0.33], { id: hairId })
      half.rotation.z = side * -0.35
      head.add(half, onFace(side * 0.13, 0.075, 0.055, 0.018, hair, { id: hairId }))
    }
  }
  if (hairStyle === 'ponytail') head.add(makeBow())
  return head
}

function makeBow(): THREE.Group {
  const id = nextId()
  const bow = group(ball(0.05, RIBBON, [0, 0, 0], { id }))
  for (const side of [-1, 1]) {
    const loop = part(new THREE.ConeGeometry(0.1, 0.2, 16).scale(1, 1, 0.45), RIBBON, [side * 0.1, 0.02, 0], { id })
    loop.rotation.z = side * (Math.PI / 2 + 0.25)
    const end = part(new THREE.ConeGeometry(0.045, 0.2, 12).scale(1, 1, 0.4), RIBBON, [side * 0.06, -0.11, 0], { id })
    end.rotation.z = side * 0.4
    bow.add(loop, end)
  }
  bow.position.copy(TAIL_KNOT).add(new THREE.Vector3(0.02, 0.1, -0.02))
  bow.rotation.y = 0.9
  return bow
}

function onTray(thing: THREE.Object3D): THREE.Group {
  thing.position.y = 0.03
  return group(rod(0.27, 0.27, 0.03, 0xb98457), thing)
}

export function makeWoman(): THREE.Group {
  const paper = box([0.44, 0.56, 0.02], 0xfffdf6)
  paper.rotation.x = -0.5
  return makePerson({ clothes: 0x6d8fa8, hair: 0x5a4036, hairStyle: 'long', holding: group(paper) })
}

export const makeTetsu = () =>
  makePerson({ clothes: 0xe6dcc6, apron: 0x7b7650, hair: 0xd9d5cc, hairStyle: 'swept', moustache: true, holding: group(box([0.32, 0.12, 0.16], 0xfdfdf8), box([0.18, 0.13, 0.17], 0x6d8fa8, [-0.08, 0, 0])) })

export const makeMomo = () =>
  makePerson({ clothes: 0xd98f8f, apron: 0xfdf3e2, hair: 0x9a6544, hairStyle: 'bun', holding: onTray(makeCake()) })

export const makeHaru = () =>
  makePerson({ clothes: 0xf4ead6, apron: 0x5f8f70, hair: 0x4b3a38, hairStyle: 'bob', holding: onTray(makeCup()) })

/** Points down at someone you can talk to. */
export function makeMarker(): THREE.Mesh {
  const marker = part(new THREE.ConeGeometry(0.17, 0.34, 4), 0xc4453a)
  marker.rotation.x = Math.PI
  marker.castShadow = false
  return marker
}
