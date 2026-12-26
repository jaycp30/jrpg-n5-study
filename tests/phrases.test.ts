import { describe, expect, it } from 'vitest'
import { parsePhrases } from '../src/phrases.ts'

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
