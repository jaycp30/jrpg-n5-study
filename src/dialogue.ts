import { renderPhrases } from './phrases.ts'
import type { VoicePlayer } from './voice.ts'

export interface Line {
  /** Left out for narration. */
  speaker?: string
  text: string
  english: string
}

export interface Conversation {
  lines: Line[]
}

export class DialogueBox {
  readonly #root: HTMLElement
  readonly #speaker: HTMLElement
  readonly #text: HTMLElement
  readonly #english: HTMLElement
  readonly #count: HTMLElement
  readonly #next: HTMLButtonElement
  readonly #player: VoicePlayer
  readonly #onClose: () => void
  #lines: Line[] = []
  #voices: string[] = []
  #index = 0
  #sound = true
  #listenFirst = false

  constructor(root: HTMLElement, player: VoicePlayer, onClose: () => void) {
    this.#root = root
    this.#speaker = find(root, '.speaker')
    this.#text = find(root, '.text')
    this.#english = find(root, '.english')
    this.#count = find(root, '.count')
    this.#next = find<HTMLButtonElement>(root, '.next')
    this.#player = player
    this.#onClose = onClose

    root.addEventListener('click', (event) => {
      const onAudioButton = event.target instanceof Element && event.target.closest('.audio')
      const selectingText = !document.getSelection()?.isCollapsed
      if (!onAudioButton && !selectingText) this.advance()
    })
    find(root, '.replay').addEventListener('click', () => this.#playLine())
    find(root, '.slow').addEventListener('click', () => this.#playLine({ slow: true }))
  }

  get isOpen(): boolean {
    return !this.#root.hidden
  }

  set sound(on: boolean) {
    this.#sound = on
    if (on) return
    this.#player.stop()
    if (this.#isTextHidden) this.#revealText()
  }

  /** Hides each new line until it has been heard. */
  set listenFirst(on: boolean) {
    this.#listenFirst = on
    if (!on && this.#isTextHidden) this.#revealText()
  }

  open(conversation: Conversation, voices: string[]): void {
    if (voices.length !== conversation.lines.length) throw new Error('Run "npm run voices": some lines have no audio')
    this.#lines = conversation.lines
    this.#voices = voices
    this.#index = 0
    this.#root.hidden = false
    this.#showLine()
    this.#next.focus()
  }

  advance(): void {
    if (this.#isTextHidden) {
      this.#revealText()
      return
    }
    this.#index += 1
    if (this.#index < this.#lines.length) {
      this.#showLine()
      return
    }
    this.#player.stop()
    this.#root.hidden = true
    this.#onClose()
  }

  get #isTextHidden(): boolean {
    return this.#root.classList.contains('text-hidden')
  }

  #revealText(): void {
    this.#root.classList.remove('text-hidden')
    this.#labelNext()
  }

  #labelNext(): void {
    const isLast = this.#index === this.#lines.length - 1
    this.#next.textContent = this.#isTextHidden ? 'みる' : isLast ? 'おわり' : 'つぎ'
  }

  #playLine(options?: { slow: boolean }): void {
    void this.#player.play(this.#voices[this.#index]!, options)
  }

  #showLine(): void {
    const line = this.#lines[this.#index]
    if (!line) throw new Error(`No dialogue line at index ${this.#index}`)

    this.#root.classList.toggle('narration', !line.speaker)
    this.#root.classList.toggle('text-hidden', this.#sound && this.#listenFirst)
    this.#speaker.textContent = line.speaker ?? ''
    this.#text.replaceChildren(renderPhrases(line.text))
    this.#english.replaceChildren(renderPhrases(line.english))
    this.#count.textContent = `${this.#index + 1} / ${this.#lines.length}`
    this.#labelNext()
    if (this.#sound) this.#playLine()
  }
}

export function find<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}
