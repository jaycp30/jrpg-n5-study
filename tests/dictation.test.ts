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

  it('accepts hiragana for katakana, and ignores quotation marks', () => {
    const line = '[1:これは] [2:『{昨日|きのう}』って いう] [3:ケーキです]。'
    expect(checkDictation('これはきのうっていうけーきです', line).correct).toBe(true)
    expect(checkDictation('これは「昨日」っていうケーキです。', line).correct).toBe(true)
    expect(shown('これはきのうっていうけきです', line)).toBe('これはきのうっていうけ＿きです')
  })

  it('accepts the kanji a keyboard offers for words written in kana', () => {
    expect(checkDictation('沢山食べて下さい', '[1:たくさん] [2:{食|た}べて ください]').correct).toBe(true)
    expect(checkDictation('皆さん、また明日', '[1:みなさん]、[2:また あした]').correct).toBe(true)
  })

  it('accepts a kanji that has two readings in one line', () => {
    const line = '[1:{日|ひ}が] [2:{三|みっ}{日|か}]'
    for (const answer of ['日が三日', 'ひが三日', '日がみっか', 'ひがみっか']) expect(checkDictation(answer, line).correct).toBe(true)
    expect(shown('日が三', line)).toBe('ひがみっ＿')
    expect(shown('日三日', line)).toBe('ひ＿みっか')
  })

  it('treats small and full-size kana as different', () => {
    expect(checkDictation('もつて', '[1:もって]').correct).toBe(false)
  })
})
