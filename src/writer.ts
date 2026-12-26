import { cuesFor, type Cue } from './timing.ts'
import type { PlayingVoice } from './voice.ts'

const LONGEST_WAIT_FOR_VOICE = 2000

/** Shows a line piece by piece, in time with its voice. A word with furigana is one piece. */
export class Writer {
  readonly #onStroke: (beats: number) => void
  readonly #onDone: () => void
  #unwritten: HTMLElement[] = []
  #run = 0

  constructor(onStroke: (beats: number) => void, onDone: () => void) {
    this.#onStroke = onStroke
    this.#onDone = onDone
  }

  get isWriting(): boolean {
    return this.#unwritten.length > 0
  }

  async write(text: HTMLElement, starting?: Promise<PlayingVoice | undefined>): Promise<void> {
    this.cancel()
    const run = this.#run
    const pieces = splitIntoPieces(text)
    this.#unwritten = pieces.map(({ element }) => element)
    for (const element of this.#unwritten) element.classList.add('unwritten')

    const tooLate = new Promise<undefined>((resolve) => setTimeout(resolve, LONGEST_WAIT_FOR_VOICE))
    const voice = starting && (await Promise.race([starting, tooLate]))
    if (run !== this.#run) return
    const cues = cuesFor(pieces.map(({ reading }) => reading), voice?.seconds)
    const start = performance.now()
    const position = voice?.position ?? (() => (performance.now() - start) / 1000)
    const tick = () => {
      if (run !== this.#run) return
      this.#writeUntil(position(), cues)
      if (this.isWriting) requestAnimationFrame(tick)
      else this.#onDone()
    }
    tick()
  }

  /** Shows the rest of the line at once. */
  finish(): void {
    if (!this.isWriting) return
    this.cancel()
    this.#onDone()
  }

  cancel(): void {
    this.#run += 1
    for (const element of this.#unwritten) element.classList.remove('unwritten')
    this.#unwritten = []
  }

  #writeUntil(seconds: number, cues: Cue[]): void {
    while (this.isWriting) {
      const { at, beats } = cues[cues.length - this.#unwritten.length]!
      if (at > seconds) return
      this.#unwritten.shift()!.classList.remove('unwritten')
      if (beats > 0) this.#onStroke(beats)
    }
  }
}

function splitIntoPieces(text: HTMLElement): { element: HTMLElement; reading: string }[] {
  const pieces: { element: HTMLElement; reading: string }[] = []
  const visit = (node: Node) => {
    if (node instanceof HTMLElement && node.localName === 'ruby') {
      pieces.push({ element: node, reading: node.querySelector('rt')!.textContent })
    } else if (node instanceof Text) {
      const characters = [...node.data].map((character) => {
        const element = document.createElement('span')
        element.textContent = character
        pieces.push({ element, reading: character })
        return element
      })
      node.replaceWith(...characters)
    } else {
      for (const child of [...node.childNodes]) visit(child)
    }
  }
  visit(text)
  return pieces
}
