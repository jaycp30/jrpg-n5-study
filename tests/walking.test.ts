import { describe, expect, it } from 'vitest'
import { distance, findPath, isFree, step, type Point, type Room } from '../src/walking.ts'

const room: Room = {
  floor: { x: 0, z: 0, width: 10, depth: 8 },
  blocked: [{ x: 1, z: 0, width: 6, depth: 1 }],
}

function expectWalkable(from: Point, path: Point[]): void {
  let here = from
  for (const next of path) {
    for (let i = 1; i <= 100; i += 1) {
      expect(isFree(room, { x: here.x + ((next.x - here.x) * i) / 100, z: here.z + ((next.z - here.z) * i) / 100 })).toBe(true)
    }
    here = next
  }
}

describe('step', () => {
  it('stays inside the room', () => expect(step(room, { x: 4.6, z: 2 }, 0.3, 0)).toEqual({ x: 4.6, z: 2 }))

  it('slides along furniture', () => {
    const { x, z } = step(room, { x: 0, z: 0.85 }, 0.1, -0.1)
    expect(x).toBeCloseTo(0.1)
    expect(z).toBeCloseTo(0.85)
  })
})

describe('findPath', () => {
  it('goes straight when nothing is in the way', () => {
    expect(findPath(room, { x: -4, z: 3 }, { x: 3, z: 3 })).toEqual([{ x: 3, z: 3 }])
  })

  it('walks around the furniture', () => {
    const from = { x: 2, z: 2 }
    const path = findPath(room, from, { x: 2, z: -2 })
    expect(path.length).toBeGreaterThan(1)
    expect(path.at(-1)).toEqual({ x: 2, z: -2 })
    expectWalkable(from, path)
  })

  it('stops next to a place it cannot stand on', () => {
    const from = { x: 1, z: 3 }
    const end = findPath(room, from, { x: 1, z: 0 }).at(-1)!
    expect(isFree(room, end)).toBe(true)
    expect(distance(end, { x: 1, z: 0 })).toBeLessThan(1.1)
  })

  it('does not move when already there', () => expect(findPath(room, { x: 0, z: 3 }, { x: 0, z: 3 })).toEqual([]))
})
