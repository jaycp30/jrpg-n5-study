import { renderPhrases } from './phrases.ts'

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
  readonly #onClose: () => void
  #lines: Line[] = []
  #index = 0

  constructor(root: HTMLElement, onClose: () => void) {
    this.#root = root
    this.#speaker = find(root, '.speaker')
    this.#text = find(root, '.text')
    this.#english = find(root, '.english')
    this.#count = find(root, '.count')
    this.#next = find<HTMLButtonElement>(root, '.next')
    this.#onClose = onClose

    root.addEventListener('click', () => {
      const selectingText = !document.getSelection()?.isCollapsed
      if (!selectingText) this.advance()
    })
  }

  get isOpen(): boolean {
    return !this.#root.hidden
  }

  open(conversation: Conversation): void {
    this.#lines = conversation.lines
    this.#index = 0
    this.#root.hidden = false
    this.#showLine()
    this.#next.focus()
  }

  advance(): void {
    this.#index += 1
    if (this.#index < this.#lines.length) {
      this.#showLine()
      return
    }
    this.#root.hidden = true
    this.#onClose()
  }

  #showLine(): void {
    const line = this.#lines[this.#index]
    if (!line) throw new Error(`No dialogue line at index ${this.#index}`)
    const isLast = this.#index === this.#lines.length - 1

    this.#root.classList.toggle('narration', !line.speaker)
    this.#speaker.textContent = line.speaker ?? ''
    this.#text.replaceChildren(renderPhrases(line.text))
    this.#english.replaceChildren(renderPhrases(line.english))
    this.#count.textContent = `${this.#index + 1} / ${this.#lines.length}`
    this.#next.textContent = isLast ? 'おわり' : 'つぎ'
  }
}

export function find<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}
