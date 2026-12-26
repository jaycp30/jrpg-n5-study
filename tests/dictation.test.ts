import { describe, expect, it } from 'vitest'
import { checkDictation } from '../src/dictation.ts'

const LINE = '[1:{私|わたし}は] [2:{紙|かみ}を] [3:{見|み}た]。'
const shown = (answer: string, line = LINE) =>
  checkDictation(answer, line).pieces.map(({ kind, text }) => (kind === 'extra' ? `(${text})` : text)).join('')

describe('checkDictation', () => {
  it.each(['わたしはかみをみた', 'わたしは かみを みた。', '私は紙を見た。', '私はかみを見た'])('accepts %s', (answer) => {
    expect(checkDictation(answer, LINE).correct).toBe(true)
  })

  it.each([
    ['わたしわかみをみた', 'わたし(わ)＿かみをみた'],
    ['わたしはかみみた', 'わたしはかみ＿みた'],
    ['わたしははかみをみた', 'わたしは(は)かみをみた'],
    ['', '＿＿＿＿＿＿＿＿＿'],
  ])('marks the mistake in "%s"', (answer, expected) => {
    expect(checkDictation(answer, LINE).correct).toBe(false)
    expect(shown(answer)).toBe(expected)
  })

  it('reads longer words before single kanji', () => {
    expect(checkDictation('昨日', '[1:{日|ひ}と] [2:{昨日|きのう}]').pieces.at(-1)).toEqual({ kind: 'match', text: 'う' })
  })

  it('treats small and full-size kana as different', () => {
    expect(checkDictation('もつて', '[1:もって]').correct).toBe(false)
  })
})
