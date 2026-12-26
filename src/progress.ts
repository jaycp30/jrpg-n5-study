import novelKanji from '../content/novel-kanji.json'

const STORAGE_KEY = 'kanji-met'
const KANJI = /\p{Script=Han}/gu
const counts: Record<string, number> = novelKanji
const total = Object.values(counts).reduce((sum, count) => sum + count, 0)

/** How much of the novel's kanji use these kanji cover, from 0 to 100. */
export function percentOfNovel(kanji: Iterable<string>): number {
  let covered = 0
  for (const one of new Set(kanji)) covered += counts[one] ?? 0
  return (covered / total) * 100
}

/** Remembers which kanji have been shown in the game. */
export class KanjiProgress {
  readonly #met = new Set(localStorage.getItem(STORAGE_KEY) ?? '')
  readonly #counter: HTMLElement

  constructor(counter: HTMLElement) {
    this.#counter = counter
    this.#show()
  }

  add(text: string): void {
    for (const kanji of text.match(KANJI) ?? []) this.#met.add(kanji)
    localStorage.setItem(STORAGE_KEY, [...this.#met].join(''))
    this.#show()
  }

  #show(): void {
    this.#counter.textContent = `${Math.floor(percentOfNovel(this.#met))}%`
  }
}
