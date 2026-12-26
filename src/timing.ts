const PAUSE_BEATS = 3.5
/** VOICEVOX adds this much silence, in seconds, before and after each line. */
const SILENCE = 0.1
const SECONDS_PER_BEAT = 0.13

export interface Cue {
  /** When to write this piece, in seconds from the start of the voice. */
  at: number
  /** How many sounds it has. Spaces and punctuation have none. */
  beats: number
}

/** Japanese gives each kana one beat, except small ones such as ょ, which share the beat before them. */
export function countBeats(kana: string): number {
  return (kana.match(/[ぁ-ゖァ-ヺー]/g) ?? []).length - (kana.match(/[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/g) ?? []).length
}

/** Spreads the pieces of a line over its voice. Without a voice, it uses a usual speaking speed. */
export function cuesFor(readings: string[], voiceSeconds?: number): Cue[] {
  const beats = readings.map(countBeats)
  const lastSound = beats.findLastIndex((count) => count > 0)
  let total = 0
  const starts = readings.map((reading, index) => {
    const start = total
    total += /[、。？！]/.test(reading) && index < lastSound ? PAUSE_BEATS : beats[index]!
    return start
  })
  const perBeat = voiceSeconds === undefined ? SECONDS_PER_BEAT : Math.max(0, voiceSeconds - 2 * SILENCE) / Math.max(1, total)
  return starts.map((start, index) => ({ at: SILENCE + start * perBeat, beats: beats[index]! }))
}
