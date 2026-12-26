import { describe, expect, it } from 'vitest'
import { parseFurigana } from '../src/furigana.ts'

describe('parseFurigana', () => {
  it('separates annotated words from plain text', () => {
    expect(parseFurigana('{紙|かみ}を {見|み}た。')).toEqual([
      { text: '紙', reading: 'かみ' },
      { text: 'を ' },
      { text: '見', reading: 'み' },
      { text: 'た。' },
    ])
  })

  it('keeps one reading over a whole word', () => {
    expect(parseFurigana('{昨日|きのう}')).toEqual([{ text: '昨日', reading: 'きのう' }])
  })

  it('returns plain text unchanged', () => {
    expect(parseFurigana('こんにちは')).toEqual([{ text: 'こんにちは' }])
  })

  it.each(['{紙|かみ', '紙|かみ}', '{紙}', '{|かみ}', '{紙|}'])('rejects broken markup %s', (markup) => {
    expect(() => parseFurigana(markup)).toThrow('Broken furigana markup')
  })
})
