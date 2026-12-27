import { describe, expect, it } from 'vitest'
import { readJson } from './folders.ts'

interface Entry {
  id: string
  sentence: string
  meaning: string
  correct: boolean
  mistake?: string
  corrections: string[]
  explanation: string
  /** Why a Japanese speaker should check this entry. */
  needsSpeaker?: string
}

const entries: Entry[] = readJson('content/evals/corrections.json')

describe('correction test set', () => {
  it('has no repeated ids or sentences', () => {
    expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length)
    expect(new Set(entries.map(({ sentence }) => sentence)).size).toBe(entries.length)
  })

  it.each(entries)('$id is complete', ({ sentence, meaning, correct, mistake, corrections, explanation }) => {
    for (const text of [sentence, meaning, explanation]) expect(text.trim()).not.toBe('')
    expect(corrections).not.toContain(sentence)
    if (correct) {
      expect(mistake).toBeUndefined()
      expect(corrections).toEqual([])
    } else {
      expect(mistake).toBeTruthy()
      expect(corrections.length).toBeGreaterThan(0)
    }
  })
})
