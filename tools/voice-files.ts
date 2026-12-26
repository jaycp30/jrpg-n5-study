import { createHash } from 'node:crypto'
import voices from '../content/voices.json' with { type: 'json' }
import type { Line } from '../src/dialogue.ts'
import { toKana, toPlainText } from '../src/phrases.ts'

export interface VoiceJob {
  file: string
  character: string
  style: string
  text: string
  kana: string
}

const withoutSpaces = (text: string) => text.replaceAll(' ', '')

/** Describes the audio a line needs. The hash changes the file name when the text or voice changes. */
export function voiceJob(line: Line, index: number): VoiceJob {
  const speaker = line.speaker ?? 'narration'
  const voice = (voices as Record<string, { character: string; style: string }>)[speaker]
  if (!voice) throw new Error(`No voice for "${speaker}" in content/voices.json`)

  const text = withoutSpaces(toPlainText(line.text))
  const kana = withoutSpaces(toKana(line.text))
  const hash = createHash('sha256').update([voice.character, voice.style, text, kana].join('|')).digest('hex')
  return { ...voice, text, kana, file: `${String(index + 1).padStart(2, '0')}-${hash.slice(0, 10)}.mp3` }
}
