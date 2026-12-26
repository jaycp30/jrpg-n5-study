import { createHash } from 'node:crypto'
import voices from '../content/voices.json' with { type: 'json' }
import type { Line } from '../src/conversation.ts'
import { toKana, toPlainText } from '../src/phrases.ts'

export interface VoiceJob {
  file: string
  character: string
  style: string
  /** Makes a quiet voice louder. 1 is normal. */
  volume?: number
  text: string
  kana: string
  /** The same line with its furigana in katakana, where ハ and ヘ are never particles. */
  katakana: string
}

const furiganaToKatakana = (markup: string) =>
  markup.replace(/\|[^}]+/g, (reading) =>
    reading.replace(/[ぁ-ゖ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) + 0x60)))

const withoutSpaces = (text: string) => text.replaceAll(' ', '')

/** Describes the audio a line needs. The hash changes the file name when the text or voice changes. */
export function voiceJob(line: Line, index: number): VoiceJob {
  const speaker = line.speaker ?? 'narration'
  const voice = (voices as Record<string, Pick<VoiceJob, 'character' | 'style' | 'volume'>>)[speaker]
  if (!voice) throw new Error(`No voice for "${speaker}" in content/voices.json`)

  const text = withoutSpaces(toPlainText(line.text))
  const kana = withoutSpaces(toKana(line.text))
  const katakana = withoutSpaces(toKana(furiganaToKatakana(line.text)))
  const parts = [voice.character, voice.style, text, kana, ...(voice.volume ? [voice.volume] : [])]
  const hash = createHash('sha256').update(parts.join('|')).digest('hex')
  return { ...voice, text, kana, katakana, file: `${String(index + 1).padStart(2, '0')}-${hash.slice(0, 10)}.mp3` }
}
