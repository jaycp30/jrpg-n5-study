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

/** A way to write some of the line, and how it sounds. */
interface Spelling {
  written: string[]
  kana: string[]
}

/** The cheapest way to line up the rest of the two texts, as a chain of steps. */
interface Path {
  mistakes: number
  pieces: Piece[]
  next?: Path
}

/**
 * Compares what was typed with the line. Kanji from the line count the same as their reading,
 * and hiragana the same as katakana, because they sound the same.
 */
export function checkDictation(answer: string, markup: string): Result {
  const pieces = align([...normalise(answer)], [...normalise(toKana(markup))], kanjiSpellings(markup))
  return { correct: pieces.every(({ kind }) => kind === 'match'), pieces }
}

function kanjiSpellings(markup: string): Spelling[] {
  const fromScript = parsePhrases(markup)
    .flatMap((phrase) => parseFurigana(phrase.markup))
    .filter((segment) => segment.reading)
    .map(({ text, reading }) => [text, reading!] as const)
  return [...fromScript, ...Object.entries(KEYBOARD_KANJI)].map(([written, kana]) => ({ written: [...normalise(written)], kana: [...normalise(kana)] }))
}

/**
 * Lines up two texts with the fewest mistakes. It works from the end to the start, so the rest is always known.
 * A kanji is compared where it stands, because the same one can have two readings in a line: {日|ひ} and {三|みっ}{日|か}.
 */
function align(typed: string[], script: string[], kanji: Spelling[]): Piece[] {
  const paths = Array.from({ length: typed.length + 1 }, () => new Array<Path>(script.length + 1))
  for (let i = typed.length; i >= 0; i -= 1) {
    for (let j = script.length; j >= 0; j -= 1) {
      paths[i]![j] = cheapestPath(i, j)
    }
  }

  const pieces: Piece[] = []
  for (let path: Path | undefined = paths[0]![0]; path; path = path.next) pieces.push(...path.pieces)
  return pieces

  function cheapestPath(i: number, j: number): Path {
    const options: Path[] = []
    const add = (mistakes: number, pieces: Piece[], next: Path) => options.push({ mistakes: next.mistakes + mistakes, pieces, next })

    if (i < typed.length && j < script.length) {
      const itself = { written: [typed[i]!], kana: [typed[i]!] }
      for (const { written, kana } of [itself, ...kanji]) {
        const fits = isAt(typed, i, written) && isAt(script, j, kana)
        if (fits) add(0, kana.map((text) => ({ kind: 'match', text })), paths[i + written.length]![j + kana.length]!)
      }
    }
    if (i < typed.length) add(1, [{ kind: 'extra', text: typed[i]! }], paths[i + 1]![j]!)
    if (j < script.length) add(1, [{ kind: 'missing', text: '＿' }], paths[i]![j + 1]!)
    // The first one wins a tie.
    return options.reduce((best, option) => (option.mistakes < best.mistakes ? option : best), options[0] ?? { mistakes: 0, pieces: [] })
  }
}

const isAt = (text: string[], start: number, part: string[]) =>
  start + part.length <= text.length && part.every((character, index) => sameSound(character, text[start + index]!))
