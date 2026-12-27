import { parseFurigana } from './furigana.ts'
import { parsePhrases, toKana } from './phrases.ts'

export interface Piece {
  kind: 'match' | 'extra' | 'missing'
  text: string
}

export interface Result {
  correct: boolean
  /** The answer lined up with the script. Missing characters show as "＿" so nothing is given away. */
  pieces: Piece[]
}

const normalise = (text: string) => text.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '')

/** Kanji that a keyboard offers for words the script writes in kana. */
const KEYBOARD_KANJI = { 沢山: 'たくさん', 下さい: 'ください', 明日: 'あした', 皆さん: 'みなさん' }

const toHiragana = (text: string) =>
  text.replace(/[ァ-ヶ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60))

const sameSound = (a: string, b: string) => toHiragana(a) === toHiragana(b)

/**
 * Compares what was typed with the line. Kanji from the line count the same as their reading,
 * and hiragana the same as katakana, because they sound the same.
 */
export function checkDictation(answer: string, markup: string): Result {
  const typed = [...normalise(replaceKanji(answer, markup))]
  const script = [...normalise(toKana(markup))]
  return { correct: sameSound(typed.join(''), script.join('')), pieces: align(typed, script) }
}

function replaceKanji(answer: string, markup: string): string {
  const fromScript = parsePhrases(markup)
    .flatMap((phrase) => parseFurigana(phrase.markup))
    .filter((segment) => segment.reading)
    .sort((a, b) => b.text.length - a.text.length)
    .map(({ text, reading }) => [text, reading!] as const)
  return [...fromScript, ...Object.entries(KEYBOARD_KANJI)].reduce((text, [kanji, kana]) => text.replaceAll(kanji, kana), answer)
}

/** Lines up two texts on their longest common run of characters. */
function align(typed: string[], script: string[]): Piece[] {
  const common = Array.from({ length: typed.length + 1 }, () => new Array<number>(script.length + 1).fill(0))
  for (let i = typed.length - 1; i >= 0; i -= 1) {
    for (let j = script.length - 1; j >= 0; j -= 1) {
      common[i]![j] = sameSound(typed[i]!, script[j]!)
        ? common[i + 1]![j + 1]! + 1
        : Math.max(common[i + 1]![j]!, common[i]![j + 1]!)
    }
  }

  const pieces: Piece[] = []
  let i = 0
  let j = 0
  while (i < typed.length || j < script.length) {
    if (i < typed.length && j < script.length && sameSound(typed[i]!, script[j]!)) {
      pieces.push({ kind: 'match', text: typed[i]! })
      i += 1
      j += 1
    } else if (i < typed.length && (j === script.length || common[i + 1]![j]! >= common[i]![j + 1]!)) {
      pieces.push({ kind: 'extra', text: typed[i]! })
      i += 1
    } else {
      pieces.push({ kind: 'missing', text: '＿' })
      j += 1
    }
  }
  return pieces
}
