import { describe, expect, it } from 'vitest'
import { allLines } from '../src/conversation.ts'
import { parsePhrases } from '../src/phrases.ts'
import { contentFolders, conversationsIn, readJson } from './folders.ts'

describe.each(contentFolders)('word meanings in %s', (folder) => {
  const chosen = Object.keys(readJson(folder, 'words.json'))
  const lines = conversationsIn(folder).flatMap(({ conversation }) => allLines(conversation))

  it('has one list of words for every phrase', () => {
    for (const { text, words } of lines) {
      const phrases = parsePhrases(text).filter(({ id }) => id !== undefined)
      expect(words.length, text).toBe(phrases.length)
    }
  })

  it('uses every chosen word, and only those', () => {
    const used = new Set(lines.flatMap(({ words }) => words.flatMap((list) => list.split(' '))))
    expect([...used].sort()).toEqual([...chosen].sort())
  })

  it('has a meaning for every chosen word (fix with "npm run glossary")', () => {
    expect(Object.keys(readJson(folder, 'glossary.json').words)).toEqual(chosen)
  })
})
