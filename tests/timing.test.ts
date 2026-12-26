import { describe, expect, it } from 'vitest'
import { countBeats, cuesFor } from '../src/timing.ts'

const startsOf = (readings: string[], seconds?: number) => cuesFor(readings, seconds).map(({ at }) => Number(at.toFixed(2)))

describe('countBeats', () => {
  it.each([
    ['かみ', 2],
    ['きょう', 2],
    ['いっぽん', 4],
    ['コーヒー', 4],
    ['。', 0],
    [' ', 0],
  ])('%s has %i', (kana, beats) => expect(countBeats(kana)).toBe(beats))
})

describe('cuesFor', () => {
  it('gives a kanji the time its reading needs', () => {
    expect(startsOf(['かみ', 'を', 'み', 'た'], 1.2)).toEqual([0.1, 0.5, 0.7, 0.9])
  })

  it('pauses after punctuation inside the line, but not at its end', () => {
    expect(startsOf(['え', '？', 'い', 'い', 'え', '。'], 1.7)).toEqual([0.1, 0.3, 1, 1.2, 1.4, 1.6])
  })

  it('writes at a usual speed without a voice', () => {
    expect(startsOf(['は', 'い'])).toEqual([0.1, 0.23])
  })

  it('writes a line with no sounds at once', () => {
    expect(startsOf(['…'], 1)).toEqual([0.1])
  })
})
