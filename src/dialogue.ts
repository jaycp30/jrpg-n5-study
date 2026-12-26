import { checkDictation } from './dictation.ts'
import { renderPhrases, toPlainText } from './phrases.ts'
import { MeaningPanel } from './meaning.ts'
import type { VoicePlayer } from './voice.ts'

export interface Line {
  /** Left out for narration. */
  speaker?: string
  text: string
  /** Words in each numbered phrase, as keys of content/words.json. */
  words: string[]
  english: string
}

export interface Conversation {
  lines: Line[]
}

interface DialogueEvents {
  /** Runs when a line becomes visible, with its plain text. */
  onRead: (text: string) => void
  onClose: () => void
}

export class DialogueBox {
  readonly #root: HTMLElement
  readonly #speaker: HTMLElement
  readonly #text: HTMLElement
  readonly #english: HTMLElement
  readonly #count: HTMLElement
  readonly #next: HTMLButtonElement
  readonly #answer: HTMLInputElement
  readonly #result: HTMLElement
  readonly #meaning: MeaningPanel
  readonly #player: VoicePlayer
  readonly #events: DialogueEvents
  #lines: Line[] = []
  #voices: string[] = []
  #index = 0
  #sound = true
  #listenFirst = false
  #dictation = false

  constructor(root: HTMLElement, player: VoicePlayer, events: DialogueEvents) {
    this.#root = root
    this.#speaker = find(root, '.speaker')
    this.#text = find(root, '.text')
    this.#english = find(root, '.english')
    this.#count = find(root, '.count')
    this.#next = find<HTMLButtonElement>(root, '.next')
    this.#answer = find<HTMLInputElement>(root, '.answer input')
    this.#result = find(root, '.result')
    this.#meaning = new MeaningPanel(find(root, '.meaning'), this.#text, (id) => this.#line.words[id - 1]!)
    this.#player = player
    this.#events = events

    root.addEventListener('click', (event) => {
      const onOtherControl = event.target instanceof Element && event.target.closest('.audio, .answer, .meaning, [role=button]')
      const selectingText = !document.getSelection()?.isCollapsed
      if (!onOtherControl && !selectingText) this.advance()
    })
    find(root, '.replay').addEventListener('click', () => this.#playLine())
    find(root, '.slow').addEventListener('click', () => this.#playLine({ slow: true }))
    find(root, '.answer').addEventListener('submit', (event) => {
      event.preventDefault()
      this.#checkAnswer()
    })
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

  /** Hides each new line and asks for it to be typed. */
  set dictation(on: boolean) {
    this.#dictation = on
    if (!on && this.#isTextHidden) this.#revealText()
  }

  open(conversation: Conversation, voices: string[]): void {
    if (voices.length !== conversation.lines.length) throw new Error('Run "npm run voices": some lines have no audio')
    this.#lines = conversation.lines
    this.#voices = voices
    this.#index = 0
    this.#root.hidden = false
    this.#showLine()
  }

  advance(): void {
    if (this.#isTextHidden) {
      this.#revealText()
      this.#next.focus()
      return
    }
    this.#index += 1
    if (this.#index < this.#lines.length) {
      this.#showLine()
      return
    }
    this.#player.stop()
    this.#root.hidden = true
    this.#events.onClose()
  }

  get #line(): Line {
    const line = this.#lines[this.#index]
    if (!line) throw new Error(`No dialogue line at index ${this.#index}`)
    return line
  }

  get #isTextHidden(): boolean {
    return this.#root.classList.contains('text-hidden')
  }

  #revealText(): void {
    this.#root.classList.remove('text-hidden', 'typing')
    this.#labelNext()
    this.#events.onRead(toPlainText(this.#line.text))
  }

  #labelNext(): void {
    const isLast = this.#index === this.#lines.length - 1
    this.#next.textContent = this.#isTextHidden ? 'みる' : isLast ? 'おわり' : 'つぎ'
  }

  #checkAnswer(): void {
    if (!this.#answer.value.trim()) return
    const { correct, pieces } = checkDictation(this.#answer.value, this.#line.text)
    if (correct) {
      this.#revealText()
      this.#next.focus()
      this.#result.textContent = 'せいかい！'
      return
    }
    this.#result.replaceChildren('もう すこし：', ...pieces.map(({ kind, text }) => {
      const element = document.createElement(kind === 'extra' ? 'del' : 'span')
      element.className = kind
      element.textContent = text
      return element
    }))
  }

  #playLine(options?: { slow: boolean }): void {
    void this.#player.play(this.#voices[this.#index]!, options)
  }

  #showLine(): void {
    const line = this.#line
    const typing = this.#sound && this.#dictation

    this.#root.classList.toggle('narration', !line.speaker)
    this.#root.classList.toggle('text-hidden', typing || (this.#sound && this.#listenFirst))
    this.#root.classList.toggle('typing', typing)
    this.#answer.value = ''
    this.#result.replaceChildren()
    this.#speaker.textContent = line.speaker ?? ''
    this.#text.replaceChildren(renderPhrases(line.text))
    this.#meaning.reset()
    this.#english.replaceChildren(renderPhrases(line.english))
    this.#count.textContent = `${this.#index + 1} / ${this.#lines.length}`
    this.#labelNext()
    if (!this.#isTextHidden) this.#events.onRead(toPlainText(line.text))
    if (this.#sound) this.#playLine()
    if (typing) this.#answer.focus()
    else this.#next.focus()
  }
}

export function find<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}
