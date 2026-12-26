import { describe, expect, it } from 'vitest'
import { parsePhrases, toKana, toPlainText } from '../src/phrases.ts'

describe('parsePhrases', () => {
  it('separates numbered phrases from plain text', () => {
    expect(parsePhrases('[1:これ]、[2:{読|よ}む]。')).toEqual([
      { id: 1, markup: 'これ' },
      { markup: '、' },
      { id: 2, markup: '{読|よ}む' },
      { markup: '。' },
    ])
  })

  it.each(['[1:これ', 'これ]', '[これ]', '[1:]', '[1:[2:これ]]'])('rejects broken markup %s', (markup) => {
    expect(() => parsePhrases(markup)).toThrow('Broken phrase markup')
  })
})

describe('text for the voices', () => {
  const markup = '[1:{私|わたし}は] [2:{紙|かみ}を] [3:{見|み}た]。'

  it('keeps the kanji without any markup', () => expect(toPlainText(markup)).toBe('私は 紙を 見た。'))
  it('replaces the kanji with their readings', () => expect(toKana(markup)).toBe('わたしは かみを みた。'))
})
