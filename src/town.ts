import * as THREE from 'three'
import {
  ground,
  makeCafe,
  makeCrate,
  makeHaru,
  makeLampPost,
  makeMenuBoard,
  makeMomo,
  makePlainShop,
  makePot,
  makeStationery,
  makeSweets,
  makeTable,
  makeTetsu,
  makeTree,
  makeWell,
  makeWoman,
  rod,
} from './models.ts'
import type { Stage, View } from './stage.ts'

export const SQUARE: View = { target: new THREE.Vector3(-2.2, 0, -0.7), height: 15, minWidth: 20, fromTop: 0.5, fromTopOnPhone: 0.5 }

/** The edges of the whole square. */
const EDGE = { left: -8.2, right: 6.4, back: -6.2, front: 7.8 }
/** The front corner is this round. */
const FRONT_CORNER = 3.4
/** The shops stand on a terrace along the back and the left. These are its edges towards the open square. */
const TERRACE = { left: -1.9, back: -0.25, corner: 1.7 }
const STEP = 0.14
const TERRACE_TOP = 0.2
const SQUARE_TOP = TERRACE_TOP - 2 * STEP

/** The whole square, or a little less all around. */
function squareShape(inset = 0): THREE.Shape {
  const { left, right, back, front } = EDGE
  return new THREE.Shape()
    .moveTo(left + inset, back + inset)
    .lineTo(right - inset, back + inset)
    .lineTo(right - inset, front - FRONT_CORNER)
    .absarc(right - FRONT_CORNER, front - FRONT_CORNER, FRONT_CORNER - inset, 0, Math.PI / 2)
    .lineTo(left + inset, front - inset)
    .closePath()
}

/** An L with a round inner corner. A wider one makes the step below it. */
function terraceShape(wider = 0): THREE.Shape {
  const { left, right, back, front } = EDGE
  const { corner } = TERRACE
  return new THREE.Shape()
    .moveTo(left, back)
    .lineTo(right, back)
    .lineTo(right, TERRACE.back + wider)
    .lineTo(TERRACE.left + corner, TERRACE.back + wider)
    .absarc(TERRACE.left + corner, TERRACE.back + corner, corner - wider, -Math.PI / 2, Math.PI, true)
    .lineTo(TERRACE.left + wider, front)
    .lineTo(left, front)
    .closePath()
}

export function buildTown(stage: Stage): void {
  const pieces = [
    ground(squareShape(0.15), SQUARE_TOP - 0.3, 0.45, 0xa98863, { pattern: 'grain', scale: 0.4 }),
    ground(squareShape(), SQUARE_TOP, 0.3, 0xd6c29b, { pattern: 'stones', scale: 0.55 }),
    ground(terraceShape(0.42), SQUARE_TOP + STEP, STEP, 0xcdbd9d, { pattern: 'stones', scale: 0.5 }),
    ground(terraceShape(), TERRACE_TOP, STEP, 0xdcc8a0, { pattern: 'stones', scale: 0.55 }),
  ]
  for (const piece of pieces) stage.place(piece, [0, piece.position.y, 0])
  stage.place(makeWell(), [2.6, SQUARE_TOP, 2.9], 0.5)
  stage.place(rod(0.72, 0.76, 0.2, 0xb9b0a0, [0, 0, 0], { pattern: 'bricks', scale: 0.2 }), [1.6, SQUARE_TOP + 0.1, 6.6])
  stage.place(makePot(1, 0xc67f5d, 0x7c9c5d, [0, 0, 0], true), [0.75, 0.2, -1.75])
  stage.place(makePot(1.2, 0x7f97a0, 0x88a765, [0, 0, 0], true), [5.55, 0.2, -1.8])
  stage.place(makePot(1, 0xb9715a, 0x97b56f, [0, 0, 0], true), [-3.8, 0.2, -1.35])
  stage.place(makeLampPost(), [1.35, 0.2, -1.75])
  stage.place(makeTree(), [-5.3, 0.2, -3.9])
  stage.place(makeTree(), [1.6, SQUARE_TOP + 0.18, 6.6], 1.2)
  stage.place(makeCrate(), [2.6, 0.2, -1.9], 0.2)

  stage.place(makePlainShop(), [-1.4, 0.2, -4])
  stage.place(makeStationery(), [3.4, 0.2, -4])
  stage.place(makeSweets(), [-6, 0.2, 0.4], Math.PI / 2)
  stage.place(makeCafe(), [-6, 0.2, 5.2], Math.PI / 2)
  stage.place(makeTable(), [-3.1, 0.2, 6.3])
  stage.place(makeMenuBoard(), [-3.6, 0.2, 7.35], 0.9)

  stage.addSpot('blank-notice', makeWoman(), [-0.2, 0.2, -1])
  stage.addSpot('stationery', makeTetsu(), [4.3, 0.2, -1])
  stage.addSpot('sweets', makeMomo(), [-2.9, 0.2, 1.4])
  stage.addSpot('cafe', makeHaru(), [-2.7, 0.2, 4.2])
}
