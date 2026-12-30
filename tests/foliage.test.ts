import { describe, expect, it } from 'vitest'
import { leafyGeometry } from '../src/foliage.ts'

const numbers = (name: string) => [...leafyGeometry(0.5, [1, 2, 3]).getAttribute(name).array]

describe('a clump of leaves', () => {
  it('has only real numbers, because one bad number makes the whole clump disappear', () => {
    for (const name of ['position', 'normal', 'uv']) expect(numbers(name).every(Number.isFinite)).toBe(true)
  })

  it('looks the same on every visit', () => expect(numbers('position')).toEqual(numbers('position')))

  it('stays close to its size, so it does not grow through a wall', () => {
    const geometry = leafyGeometry(0.5, [1, 2, 3])
    geometry.computeBoundingSphere()
    expect(geometry.boundingSphere!.radius).toBeLessThan(0.5 * 1.45)
  })
})
