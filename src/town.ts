import * as THREE from 'three'
import {
  box,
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
  makeWoman,
} from './models.ts'
import type { Stage, View } from './stage.ts'

export const SQUARE: View = { target: new THREE.Vector3(-2.2, 0, -0.7), height: 15, minWidth: 20, fromTop: 0.5, fromTopOnPhone: 0.5 }

export function buildTown(stage: Stage): void {
  stage.place(box([14.3, 0.5, 13.7], 0xa98863, [0, 0, 0], { pattern: 'grain', scale: 0.4 }), [-0.9, -0.35, 0.8])
  stage.place(box([14.6, 0.3, 14], 0xdcc8a0, [0, 0, 0], { pattern: 'stones', scale: 0.55 }), [-0.9, 0.05, 0.8])
  stage.place(makePot(1, 0xc67f5d, 0x7c9c5d, [0, 0, 0]), [0.75, 0.2, -1.75])
  stage.place(makePot(1.2, 0x7f97a0, 0x88a765, [0, 0, 0]), [5.55, 0.2, -1.8])
  stage.place(makePot(1, 0xb9715a, 0x97b56f, [0, 0, 0]), [-3.8, 0.2, -1.35])
  stage.place(makeLampPost(), [1.35, 0.2, -1.75])
  stage.place(makeTree(), [-5.3, 0.2, -3.9])
  stage.place(makeTree(), [5.3, 0.2, 6.4], 1.2)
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
