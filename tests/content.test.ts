import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { allLines } from '../src/conversation.ts'
import { parseFurigana } from '../src/furigana.ts'
import { parsePhrases } from '../src/phrases.ts'
import { contentFolders, conversationsIn } from './folders.ts'

const MAX_NEW_KANJI_PER_LINE = 2
const PHRASE_COLOURS = 4
const KANJI = /\p{Script=Han}/gu
const phraseIds = (markup: string) => [...new Set(parsePhrases(markup).flatMap(({ id }) => id ?? []))].sort()
const kanjiIn = (text: string) => text.match(KANJI) ?? []

const conversations = contentFolders.flatMap((folder) => conversationsIn(folder).map((one) => ({ ...one, folder })))
const wordList = readFileSync(new URL('../content/novel-words.csv', import.meta.url), 'utf8')
const novelKanji = new Set(kanjiIn(wordList))

describe.each(conversations)('$folder/$name', ({ conversation }) => {
  const lines = allLines(conversation)
  const parsed = lines.map((line) => parsePhrases(line.text).flatMap(({ markup }) => parseFurigana(markup)))

  it('gives every kanji a reading written in kana', () => {
    for (const { text, reading } of parsed.flat()) {
      if (reading) expect(reading).toMatch(/^[ぁ-ゖァ-ヺー]+$/)
      else expect(kanjiIn(text)).toEqual([])
    }
  })

  it('matches every coloured Japanese phrase with English', () => {
    for (const { text, english } of lines) {
      const ids = phraseIds(text)
      expect(ids.length, text).toBeGreaterThan(0)
      expect(ids.length, text).toBeLessThanOrEqual(PHRASE_COLOURS)
      expect(ids, text).toEqual(ids.map((_, index) => index + 1))
      expect(phraseIds(english), text).toEqual(ids)
    }
  })

  it('keeps speaker names readable without furigana', () => {
    for (const { speaker } of lines) expect(kanjiIn(speaker ?? '')).toEqual([])
  })

  it(`adds at most ${MAX_NEW_KANJI_PER_LINE} new kanji per line, all used in the novel`, () => {
    const met = new Set<string>()
    for (const segments of parsed) {
      const text = segments.map((segment) => segment.text).join('')
      const added = new Set(kanjiIn(text).filter((kanji) => !met.has(kanji)))
      expect(added.size, text).toBeLessThanOrEqual(MAX_NEW_KANJI_PER_LINE)
      for (const kanji of added) {
        expect(novelKanji, text).toContain(kanji)
        met.add(kanji)
      }
    }
  })
})
