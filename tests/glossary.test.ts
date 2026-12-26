import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Conversation } from '../src/dialogue.ts'
import { parsePhrases } from '../src/phrases.ts'

const read = (path: string) => JSON.parse(readFileSync(new URL(`../content/${path}`, import.meta.url), 'utf8'))
const chosen = Object.keys(read('words.json'))
const files = readdirSync(new URL('../content/dialogue/', import.meta.url))
const conversations: Conversation[] = files.map((file) => read(`dialogue/${file}`))
const lines = conversations.flatMap((conversation) => conversation.lines)

describe('word meanings', () => {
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
    expect(Object.keys(read('glossary.json').words)).toEqual(chosen)
  })
})
