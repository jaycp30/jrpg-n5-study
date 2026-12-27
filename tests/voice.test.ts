import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { allLines } from '../src/conversation.ts'
import { voiceJob } from '../tools/voice-files.ts'
import { contentFolders, conversationsIn, readJson } from './folders.ts'

// A story can be played before it has any voices.
const conversations = contentFolders
  .filter((folder) => existsSync(join(folder, 'voice')))
  .flatMap((folder) => conversationsIn(folder).map((one) => ({ ...one, folder })))

describe.each(conversations)('voices for $folder/$name', ({ folder, name, conversation }) => {
  it('has current audio for every line and nothing left over (fix with "npm run voices")', () => {
    const voices = readJson(folder, 'voices.json')
    const audio = readdirSync(join(folder, 'voice', name))
    expect(audio.sort()).toEqual(allLines(conversation).map((line, index) => voiceJob(voices, line, index).file))
  })
})
