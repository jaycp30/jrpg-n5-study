import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  ball,
  box,
  bush,
  CREAM,
  DARK_WOOD,
  flattenShading,
  ground,
  group,
  lamplight,
  lettering,
  makeCup,
  makePot,
  makeTable,
  makeTree,
  part,
  rod,
  SIGN,
  stool,
  TIMBER,
  windowBars,
} from './models.ts'
import { Leaves, Puffs, type Showing } from './acting.ts'
import { MIST, nextId } from './ink-wash.ts'
import type { Stage, View } from './stage.ts'
import type { Room } from './walking.ts'

export const WHOLE_ROOM: View = { target: new THREE.Vector3(0, 0.6, -0.2), height: 12.5, minWidth: 19.4, fromTop: 0.5, fromTopOnPhone: 0.45 }

const WALL_HEIGHT = 3.1
const COUNTER_TOP = 1
/** The garden lies a little lower than the floor. */
const GARDEN = -0.26
/** Behind the wall, where people come in from. */
export const OUTSIDE = { x: -5.8, z: 1.9 }

export const CAFE_ROOM: Room = {
  floor: { x: 0, z: -0.25, width: 10, depth: 9.5 },
  blocked: [
    { x: 0, z: -4.5, width: 10, depth: 1 },
    { x: 0.6, z: -2, width: 2.8, depth: 2.4 },
    { x: 1.7, z: 0.6, width: 6.6, depth: 0.8 },
    { x: 1.7, z: 1.35, width: 6.6, depth: 0.5 },
    { x: -2.2, z: 3.2, width: 1.9, depth: 1.9 },
    { x: 2.6, z: 3.2, width: 1.9, depth: 1.9 },
    { x: -4.6, z: -0.3, width: 0.6, depth: 0.6 },
  ],
}

/** The café from inside. The stage hides the walls that are near the camera. */
export function buildCafeRoom(stage: Stage, { board, cups, filled = 0, cooking = false }: { board: string[]; cups: number; filled?: number; cooking?: boolean }): void {
  makeGarden(stage)
  stage.place(box([10.4, 0.5, 9.9], 0x9a7452, [0, 0, 0], { pattern: 'planks', scale: 0.55 }), [0, -0.25, -0.25])
  stage.addWall(
    { x: 0, z: -1 },
    stage.place(makeWall(10.4, 0xf1e1c0, [{ at: 0.2, bottom: 1.5, width: 1.9, height: 1.1, panes: 3 }]), [0, 0, -5.1]),
    stage.place(makeHood(), [-1.5, 2.3, -5]),
    stage.place(makeShelf(), [3, 1.95, -4.85]),
    stage.place(makeGardenTree(), [2.5, GARDEN, -6.35]),
    stage.place(makeHedge(), [-0.75, GARDEN, -5.95]),
  )
  stage.addWall(
    { x: -1, z: 0 },
    stage.place(
      makeWall(9.9, 0xead3a4, [
        { at: 1.65, bottom: 1.2, width: 1.9, height: 1.3, panes: 3 },
        { at: -3.95, bottom: 1.2, width: 1.5, height: 1.3, panes: 2 },
      ]),
      [-5.1, 0, -0.25],
      Math.PI / 2,
    ),
    stage.addProp('door', makeDoor(), [-4.96, 0, 1.9], Math.PI / 2),
    stage.addProp('board', makeBlackboard(board), [-4.94, 1.15, 0.25], Math.PI / 2),
    stage.place(makeGardenTree(), [-6.35, GARDEN, -0.2], Math.PI / 2),
    stage.place(makeHedge(), [-5.95, GARDEN, -2.7], 1.7),
    stage.place(makeHedge(), [-5.95, GARDEN, 3.6], 1.4),
  )
  stage.addWall(
    { x: 0, z: 1 },
    ...withoutShadow(
      stage.place(makeWall(10.4, 0xf1e1c0, [{ at: -0.2, bottom: 1.2, width: 5, height: 1.35, panes: 6 }]), [0, 0, 4.6], Math.PI),
      stage.place(makeBookshelf(), [0.2, 0, 4.35], Math.PI),
      stage.place(makeGardenTree(), [-3.4, GARDEN, 5.85], Math.PI),
      stage.place(makeHedge(), [1.3, GARDEN, 5.45]),
    ),
  )
  stage.addWall(
    { x: 1, z: 0 },
    ...withoutShadow(
      stage.place(makeWall(9.9, 0xead3a4, []), [5.1, 0, -0.25], -Math.PI / 2),
      stage.place(makePans(), [4.94, 1.6, -2], -Math.PI / 2),
      stage.place(makePicture(0.8, 1, 0x9fc4c4, 0x7c9c5d), [4.97, 1.45, 1.1], -Math.PI / 2),
      stage.place(makePicture(0.95, 0.72, 0xf0d9a8, 0xc67f5d), [4.97, 1.6, 2.3], -Math.PI / 2),
      stage.place(makeCoatHooks(), [4.95, 1.75, 3.65], -Math.PI / 2),
      stage.place(makeGardenTree(), [6.35, GARDEN, 1.4], -Math.PI / 2),
    ),
  )

  // Lights the room at night.
  stage.place(lamplight([0, 0, 0], 26, 14), [0.5, 3.4, 1.4])

  stage.place(makeFridge(), [-4.2, 0, -4.5])
  stage.place(makeKitchenCounter(), [0.9, 0, -4.5])

  stage.place(makeWorktable(cups, filled), [0.6, 0, -2])
  stage.place(makeCounter(), [1.7, 0, 0.6])
  stage.addProp('coffee', makeCoffeeMaker(), [2.9, COUNTER_TOP, 0.6])
  if (cooking) stage.place(makePuffs(6, 0.2, 1, STEAM), [-1.85, 1.5, -4.5])
  for (const x of [-0.4, 1.3, 3, 4.6]) stage.place(stool([0, 0, 0]), [x, 0, 1.4])
  stage.place(makeTable(), [-2.2, 0, 3])
  stage.place(makeTable(), [2.6, 0, 3])
  stage.place(makePot(1.3, 0xc67f5d, 0x7c9c5d, [0, 0, 0]), [-4.6, 0, -0.3])
}

function rectangle(left: number, bottom: number, width: number, height: number): THREE.Shape {
  const [right, top] = [left + width, bottom + height]
  return new THREE.Shape([new THREE.Vector2(left, bottom), new THREE.Vector2(right, bottom), new THREE.Vector2(right, top), new THREE.Vector2(left, top)])
}

interface Opening {
  /** The middle, measured along the wall from its own middle. Seen from inside, more is further right. */
  at: number
  bottom: number
  width: number
  height: number
  panes: number
}

/** A wall that faces +z. The windows are holes, so that the garden can be seen through them. */
function makeWall(length: number, color: number, openings: Opening[]): THREE.Group {
  const plaster = rectangle(-length / 2, 0, length, WALL_HEIGHT)
  const wall = group(
    box([length, 0.16, 0.3], TIMBER, [0, WALL_HEIGHT - 0.08, 0], { pattern: 'grain' }),
    box([length - 0.45, 0.18, 0.06], DARK_WOOD, [0, 0, 0.13]),
  )
  for (const { at, bottom, width, height, panes } of openings) {
    plaster.holes.push(rectangle(at - width / 2, bottom, width, height))
    const bars = windowBars(width, height, panes)
    bars.position.set(at, bottom, 0.13)
    wall.add(bars)
  }
  wall.add(part(new THREE.ExtrudeGeometry(plaster, { depth: 0.2, bevelEnabled: false }), color, [0, 0, -0.1]))
  return wall
}

/** Hangs over the stove, with a chimney through the roof. */
function makeHood(): THREE.Group {
  const copper = 0xc98a62
  const rim = 0xa8694f
  // Four sides, turned so that they are flat to the wall.
  const funnel = new THREE.CylinderGeometry(0.36, 0.98, 0.62, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.66)
  return group(
    box([1.42, 0.14, 0.94], rim, [0, 0, 0.47]),
    part(funnel, copper, [0, 0.45, 0.46]),
    box([0.5, 1, 0.36], copper, [0, 0.74, 0.3]),
    box([0.62, 0.1, 0.48], rim, [0, 1.7, 0.3]),
  )
}

/** Grass around the café, with two stones in front of the door. */
function makeGarden(stage: Stage): void {
  stage.place(ground(rectangle(-6.8, -6.55, 13.6, 13.1), GARDEN, 0.28, 0x9db57a, { pattern: 'leaves', scale: 0.3 }), [0, GARDEN, -0.25])
  stage.place(box([13.3, 0.3, 12.8], 0x9a7452, [0, 0, 0], { pattern: 'grain', scale: 0.4 }), [0, GARDEN - 0.43, -0.25])
  for (const [x, z] of [[-5.75, 1.9], [-6.25, 2.05]] as const) stage.place(rod(0.32, 0.34, 0.08, 0xc6bca8), [x, GARDEN + 0.04, z])
}

/** Turned so that the shortest branches point at +z, because a wall stands there. */
function makeGardenTree(): THREE.Group {
  const tree = makeTree()
  tree.scale.setScalar(0.92)
  tree.rotation.y = 0.47
  return group(tree)
}

function makeHedge(): THREE.Group {
  return new Leaves([
    bush(0.52, [-0.62, 0.62, 0], 0x7c9c5d, nextId(), 1.15),
    bush(0.6, [0.1, 0.95, -0.05], 0x88a765, nextId(), 1.2),
    bush(0.46, [0.78, 0.55, 0.05], 0x6f9058, nextId(), 1.1),
  ])
}

function makeFridge(): THREE.Group {
  const white = 0xe7ece6
  return group(
    box([1.3, 2.2, 0.9], white),
    box([1.24, 0.75, 0.06], 0xf4f6f0, [0, 1.4, 0.45]),
    box([1.24, 1.3, 0.06], 0xf4f6f0, [0, 0.06, 0.45]),
    box([0.07, 0.4, 0.08], 0x8e9a98, [0.48, 1.5, 0.5]),
    box([0.07, 0.6, 0.08], 0x8e9a98, [0.48, 0.65, 0.5]),
  )
}

function makeKitchenCounter(): THREE.Group {
  const iron = 0x4d5653
  const counter = group(
    box([8, 0.92, 0.9], 0x8fa79a, [0, 0, 0], { pattern: 'planks', scale: 0.8 }),
    box([8.1, 0.1, 1], 0xcfc4ae, [0, 0.92, 0]),
    box([1.5, 0.05, 0.8], iron, [-2.4, 1.02, 0]),
    box([1.3, 0.55, 0.05], iron, [-2.4, 0.25, 0.45]),
    box([1.1, 0.04, 0.6], 0x9fb0b0, [0.2, 1.02, 0]),
    rod(0.03, 0.03, 0.4, 0x8e9a98, [0.2, 1.02, -0.32]),
    box([0.05, 0.05, 0.3], 0x8e9a98, [0.2, 1.4, -0.2]),
  )
  counter.add(rod(0.26, 0.24, 0.3, 0xc67f5d, [-2.75, 1.07, 0]), rod(0.28, 0.28, 0.04, 0xa4604c, [-2.75, 1.37, 0]), ball(0.05, DARK_WOOD, [-2.75, 1.45, 0]))
  counter.add(rod(0.2, 0.16, 0.18, 0x6d8fa8, [-2.05, 1.07, 0.05]), box([0.4, 0.04, 0.05], DARK_WOOD, [-1.7, 1.18, 0.05]))
  counter.add(makeEggs())
  counter.add(box([0.36, 0.5, 0.3], 0xb98457, [2, 1.02, 0], { pattern: 'grain' }), box([0.36, 0.5, 0.3], 0xe0b354, [2.45, 1.02, 0.05]))
  return counter
}

function makeEggs(): THREE.Group {
  const tray = group(box([0.62, 0.06, 0.46], 0xb9b3a8))
  const egg = new THREE.SphereGeometry(0.066, 14, 10).scale(1, 1.25, 1)
  flattenShading(egg)
  for (let i = 0; i < 12; i += 1) tray.add(part(egg, 0xf3dcc0, [((i % 4) - 1.5) * 0.145, 0.11, (Math.floor(i / 4) - 1) * 0.145]))
  tray.position.set(1.25, 1.02, 0)
  return tray
}

function makeShelf(): THREE.Group {
  const shelf = group(box([2.8, 0.08, 0.36], TIMBER, [0, 0, 0], { pattern: 'grain' }))
  const jars = [0xc67f5d, 0x7f97a0, 0xe0b354, 0x5f8f70, 0xb9696b, 0xe9c07f]
  jars.forEach((color, i) => shelf.add(rod(0.13, 0.13, 0.3, color, [(i - 2.5) * 0.44, 0.08, 0]), rod(0.1, 0.1, 0.06, DARK_WOOD, [(i - 2.5) * 0.44, 0.38, 0])))
  return shelf
}

/** The sun shines from this side, so with shadows these walls would darken the whole room. */
function withoutShadow(...things: THREE.Object3D[]): THREE.Object3D[] {
  for (const thing of things) thing.traverse((part) => (part.castShadow = false))
  return things
}

/** A long, low shelf with books, and a small plant at each end. */
function makeBookshelf(): THREE.Group {
  const colors = [0xb9696b, 0x7f97a0, 0xe0b354, 0x5f8f70, 0xe9dcc0, 0xc67f5d]
  const shelf = group(
    box([4.6, 0.06, 0.28], TIMBER, [0, 0.06, 0], { pattern: 'grain' }),
    box([4.6, 0.06, 0.28], TIMBER, [0, 0.66, 0], { pattern: 'grain' }),
    box([4.6, 0.6, 0.04], DARK_WOOD, [0, 0.08, -0.12]),
    makePot(0.5, 0xc67f5d, 0x7c9c5d, [-1.95, 0.72, 0]),
    makePot(0.45, 0x7f97a0, 0x88a765, [1.95, 0.72, 0]),
  )
  for (const x of [-2.27, -0.76, 0.76, 2.27]) shelf.add(box([0.06, 0.66, 0.28], TIMBER, [x, 0, 0]))
  for (const [section, count] of [[-1.5, 9], [0, 6], [1.5, 8]] as const) {
    for (let i = 0; i < count; i += 1) {
      shelf.add(box([0.11, 0.36 + 0.05 * ((i * 5) % 3), 0.2], colors[(i * 7 + count) % colors.length]!, [section - 0.6 + i * 0.13, 0.12, 0.01]))
    }
  }
  return shelf
}

/** A landscape: sky and one hill. */
function makePicture(width: number, height: number, sky: number, hill: number): THREE.Group {
  return group(
    box([width, height, 0.05], DARK_WOOD),
    box([width - 0.14, height - 0.14, 0.02], sky, [0, 0.07, 0.03]),
    part(new THREE.CircleGeometry((width - 0.14) / 2, 28, 0, Math.PI), hill, [0, 0.07, 0.045]),
  )
}

function makeCoatHooks(): THREE.Group {
  const hooks = group(box([1.3, 0.14, 0.05], TIMBER, [0, 0, 0], { pattern: 'grain' }))
  for (const x of [-0.48, -0.16, 0.16, 0.48]) hooks.add(box([0.05, 0.05, 0.13], DARK_WOOD, [x, 0.03, 0.08]))
  // A scarf over one of them.
  hooks.add(box([0.17, 0.85, 0.05], 0xb9696b, [-0.48, -0.72, 0.1]), box([0.17, 0.62, 0.05], 0xc98484, [-0.42, -0.49, 0.15]))
  return hooks
}

/** Pans hanging from a rail. */
function makePans(): THREE.Group {
  const iron = 0x4d5653
  const rail = group(box([2.2, 0.06, 0.06], TIMBER, [0, 0.72, 0.04]))
  for (const [x, radius, color] of [[-0.75, 0.3, iron], [0, 0.24, 0xc67f5d], [0.65, 0.2, 0x8e9a98]] as const) {
    const pan = rod(radius, radius * 0.85, 0.09, color)
    pan.rotation.x = Math.PI / 2
    pan.position.set(x, 0.28 - radius, 0.08)
    rail.add(pan, box([0.06, 0.45, 0.04], DARK_WOOD, [x, 0.27, 0.06]))
  }
  return rail
}

function makeDoor(): THREE.Group {
  // Drawn around its hinge, on the side away from the usual camera, so an open door hides nobody.
  const leaf = group(
    box([1.08, 2.2, 0.1], 0x5f8f70, [-0.54, 0, 0], { pattern: 'planks', scale: 0.27 }),
    box([0.7, 0.8, 0.1], 0xf3d38b, [-0.54, 1.15, 0.03]),
    box([0.05, 0.8, 0.1], DARK_WOOD, [-0.54, 1.15, 0.06]),
    ball(0.055, 0xd8a24a, [-0.96, 1, 0.1]),
  )
  leaf.name = 'leaf'
  leaf.position.set(0.54, 0, 0.02)
  const daylight = 0xcfe3ea
  return group(box([1.3, 2.35, 0.08], DARK_WOOD), box([1.08, 2.2, 0.02], daylight, [0, 0, 0.035]), leaf)
}

/** Dark letters on cream, because the ink is always dark. */
function makeBlackboard(lines: string[]): THREE.Group {
  const board = group(
    box([1.15, 1.35, 0.06], DARK_WOOD),
    part(new THREE.PlaneGeometry(1, 1.2), SIGN, [0, 0.675, 0.04], { drawing: lettering(lines, 400, 480, 88) }),
  )
  board.userData.showing = { lift: 0.15, grow: 1.35 } satisfies Showing
  return board
}

/** The counter between the kitchen and the customers. */
function makeCounter(): THREE.Group {
  const counter = group(
    box([6.4, COUNTER_TOP - 0.1, 0.6], 0xb98457, [0, 0, 0], { pattern: 'planks', scale: 0.5 }),
    box([6.6, 0.1, 0.8], TIMBER, [0, COUNTER_TOP - 0.1, 0], { pattern: 'grain' }),
  )
  for (const x of [-0.6, 0, 2.2]) {
    const cup = makeCup()
    cup.position.set(x, COUNTER_TOP, 0.1)
    counter.add(cup)
  }
  return counter
}

function makeCoffeeMaker(): THREE.Group {
  const iron = 0x4d5653
  const steam = makePuffs(6, 0.15, 0.8, STEAM)
  steam.position.y = 0.5
  steam.name = 'steam'
  return group(rod(0.13, 0.17, 0.26, 0xb98457), rod(0.17, 0.1, 0.16, iron, [0, 0.26, 0]), box([0.34, 0.03, 0.05], iron, [0.1, 0.45, 0]), steam)
}

function makeWorktable(cups: number, filled: number): THREE.Group {
  const table = group(box([2.8, 0.1, 2.4], 0xd9b98a, [0, 0.8, 0], { pattern: 'grain' }))
  for (const x of [-1.25, 1.25]) for (const z of [-1.05, 1.05]) table.add(box([0.14, 0.8, 0.14], TIMBER, [x, 0, z]))
  const across = 10
  const down = Math.ceil(cups / across)
  const inRows = (count: number, y: number, shape: () => THREE.BufferGeometry) =>
    Array.from({ length: count }, (_, i) => shape().translate(((i % across) - (across - 1) / 2) * 0.26, y, (Math.floor(i / across) - (down - 1) / 2) * 0.225))
  if (cups) table.add(part(mergeGeometries(inRows(cups, 0.985, () => new THREE.CylinderGeometry(0.1, 0.075, 0.17, 14))), CREAM))
  if (filled) table.add(part(mergeGeometries(inRows(filled, 1.075, () => new THREE.CylinderGeometry(0.085, 0.085, 0.02, 14))), 0xf0b93f))
  return table
}

/** Rises from something burnt. */
export function makeSmoke(): THREE.Group {
  return group(rod(0.17, 0.17, 0.02, 0x2f2624), makePuffs(8, 0.27, 1.6, 0xa9a39c))
}

const STEAM = 0xf3efe6

function makePuffs(count: number, size: number, height: number, color: number): Puffs {
  const puffs = Array.from({ length: count }, () => ball(size, color, [0, 0, 0], { id: MIST }))
  for (const puff of puffs) puff.castShadow = false
  return new Puffs(puffs, height)
}

/** Lies on a table with its screen lit. */
export function makePhone(): THREE.Group {
  const phone = group(box([0.24, 0.03, 0.44], 0x4d5653), box([0.2, 0.01, 0.38], 0xcfe3ea, [0, 0.03, 0]))
  phone.userData.showing = { lift: 0.35, grow: 2.2 } satisfies Showing
  return phone
}

/** A sheet of paper on the counter, facing the camera. */
export function makePaper(): THREE.Group {
  const sheet = box([0.5, 0.62, 0.02], 0xfffdf6)
  sheet.rotation.x = -0.75
  const writing = part(new THREE.PlaneGeometry(0.46, 0.3), 0xfffdf6, [0, 0, 0.014], { drawing: lettering(['100'], 368, 240, 190) })
  writing.name = 'writing'
  sheet.add(writing)
  const paper = group(sheet)
  paper.userData.showing = { lift: 1.2, grow: 2.2 } satisfies Showing
  return paper
}
