import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import novelKanji from '../content/novel-kanji.json'
import { percentOfNovel } from '../src/progress.ts'
import { countKanji } from '../tools/kanji.ts'

const content = new URL('../content/', import.meta.url)

it('uses current kanji counts (fix with "npm run kanji")', () => {
  expect(novelKanji).toEqual(countKanji(readFileSync(new URL('novel-words.csv', content), 'utf8')))
})

it('leaves character names out of the counts', () => {
  expect(countKanji('word,name,count\n本人,,3\n本田,yes,9\n')).toEqual({ 本: 3, 人: 3 })
})

it('goes from 0 to 100 and ignores repeats and unknown kanji', () => {
  expect(percentOfNovel('')).toBe(0)
  expect(percentOfNovel('人人')).toBe(percentOfNovel('人'))
  expect(percentOfNovel('鬱')).toBe(0)
  expect(percentOfNovel(Object.keys(novelKanji))).toBe(100)
})

it('covers at least 45% of the novel across all conversations', () => {
  const folder = new URL('dialogue/', content)
  const text = readdirSync(folder).map((file) => readFileSync(new URL(file, folder), 'utf8')).join('')
  expect(percentOfNovel(text)).toBeGreaterThanOrEqual(45)
})
