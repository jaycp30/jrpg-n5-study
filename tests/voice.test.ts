import { readdirSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Conversation } from '../src/dialogue.ts'
import { voiceJob } from '../tools/voice-files.ts'

const content = new URL('../content/', import.meta.url)

describe.each(readdirSync(new URL('dialogue/', content)))('voices for %s', (file) => {
  it('has current audio for every line and nothing left over (fix with "npm run voices")', () => {
    const { lines }: Conversation = JSON.parse(readFileSync(new URL(`dialogue/${file}`, content), 'utf8'))
    const audio = readdirSync(new URL(`voice/${basename(file, '.json')}/`, content))
    expect(audio.sort()).toEqual(lines.map((line, index) => voiceJob(line, index).file))
  })
})
