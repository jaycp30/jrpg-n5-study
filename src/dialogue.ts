import { allLines, isChoice, Story, type Choice, type Conversation, type Line, type Reply } from './conversation.ts'
import { checkDictation } from './dictation.ts'
import { renderPhrases, renderPlain, toPlainText } from './phrases.ts'
import { MeaningPanel, type Meaning } from './meaning.ts'
import { Pen } from './pen.ts'
import { toRomaji } from './romaji.ts'
import type { PlayingVoice, VoicePlayer } from './voice.ts'
import { Writer } from './writer.ts'

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

/** The button springs back up. Used for every way to press it, because CSS :active misses the Enter key. */
function springBack(button: HTMLElement): void {
  if (reducedMotion.matches) return
  const pressed = { transform: 'translateY(3px)', boxShadow: '0 0 0 var(--ink)', background: 'var(--pressed)' }
  button.animate([pressed, { ...pressed, offset: 0.35 }, { transform: 'translateY(-1.5px)', offset: 0.7 }, {}], { duration: 220, easing: 'ease-out' })
}

interface DialogueEvents {
  /** Runs when a line becomes visible, with its plain text. */
  onRead: (text: string) => void
  /** Runs when the next line begins, even if its text is still hidden. */
  onLine: (line: Line) => void
  onClose: () => void
}

export class DialogueBox {
  readonly #root: HTMLElement
  readonly #speaker: HTMLElement
  readonly #text: HTMLElement
  readonly #romaji: HTMLElement
  readonly #english: HTMLElement
  readonly #count: HTMLElement
  readonly #next: HTMLButtonElement
  readonly #answer: HTMLInputElement
  readonly #result: HTMLElement
  readonly #replies: HTMLElement
  readonly #meaning: MeaningPanel
  readonly #player: VoicePlayer
  readonly #pen = new Pen()
  readonly #writer = new Writer((beats) => this.#pen.write(beats), () => this.#setWriting(false))
  readonly #events: DialogueEvents
  #story = new Story({ lines: [] })
  #voices = new Map<Line, string>()
  /** The line on screen. It stays there while the player chooses a reply to it. */
  #line!: Line
  #sound = true
  #listenFirst = false
  #dictation = false

  constructor(root: HTMLElement, player: VoicePlayer, glossary: Record<string, Meaning>, events: DialogueEvents) {
    this.#root = root
    this.#speaker = find(root, '.speaker')
    this.#text = find(root, '.text')
    this.#romaji = find(root, '.romaji')
    this.#english = find(root, '.english')
    this.#count = find(root, '.count')
    this.#next = find<HTMLButtonElement>(root, '.next')
    this.#answer = find<HTMLInputElement>(root, '.answer input')
    this.#result = find(root, '.result')
    this.#replies = find(root, '.replies')
    this.#meaning = new MeaningPanel(find(root, '.meaning'), this.#text, (id) => this.#line.words[id - 1]!, glossary)
    this.#player = player
    this.#events = events

    root.addEventListener('click', (event) => {
      const onOtherControl = event.target instanceof Element && event.target.closest('.audio, .answer, .replies, .meaning, [role=button]')
      // Dragging over the text to select it also ends in a click. A press of the button is always meant.
      const selectingText = !document.getSelection()?.isCollapsed && event.target !== this.#next
      if (!onOtherControl && !selectingText) this.advance()
    })
    const replay = find(root, '.replay')
    replay.addEventListener('click', () => {
      springBack(replay)
      this.#replay()
    })
    const slow = find(root, '.slow')
    slow.addEventListener('click', () => {
      springBack(slow)
      this.#replay({ slow: true })
    })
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
    this.#pen.on = on
    if (on) return
    this.#player.stop()
    this.#writer.finish()
    if (!this.#isTextHidden) return
    if (this.#line.typed) this.#showTextToCopy()
    else this.#revealText()
  }

  /** Hides each new line until it has been heard. */
  set listenFirst(on: boolean) {
    this.#listenFirst = on
    // While the line is being typed, its text is the answer.
    if (!on && this.#isTextHidden && !this.#isTyping) this.#revealText()
  }

  /** Hides each new line and asks for it to be typed. */
  set dictation(on: boolean) {
    this.#dictation = on
    if (on || !this.#isTextHidden || this.#line.typed) return
    if (this.#listenFirst) this.#root.classList.remove('typing')
    else this.#revealText()
  }

  /** A story without voices has no audio addresses at all. */
  open(conversation: Conversation, voices: string[]): void {
    const lines = allLines(conversation)
    if (voices.length && voices.length !== lines.length) throw new Error('Run "npm run voices": some lines have no audio')
    this.#voices = new Map(voices.map((voice, index) => [lines[index]!, voice]))
    this.#story = new Story(conversation)
    this.#root.hidden = false
    this.#showStep()
  }

  advance(): void {
    if (this.#isChoosing) return
    springBack(this.#next)
    if (this.#writer.isWriting) {
      this.#writer.finish()
      this.#next.focus()
      return
    }
    if (this.#isTextHidden) {
      this.#revealText()
      this.#next.focus()
      return
    }
    this.#story.next()
    if (this.#story.current) {
      this.#showStep()
      return
    }
    this.#player.stop()
    this.#root.hidden = true
    this.#events.onClose()
  }

  get #isChoosing(): boolean {
    return this.#root.classList.contains('choosing')
  }

  get #isTextHidden(): boolean {
    return this.#root.classList.contains('text-hidden')
  }

  get #isTyping(): boolean {
    return this.#root.classList.contains('typing')
  }

  #revealText(): void {
    this.#root.classList.remove('text-hidden', 'typing')
    this.#labelNext()
    this.#events.onRead(toPlainText(this.#line.text))
  }

  /** Without sound there is nothing to write down, so the player copies the line. */
  #showTextToCopy(): void {
    this.#root.classList.remove('text-hidden')
    this.#labelNext()
    this.#events.onRead(toPlainText(this.#line.text))
  }

  #labelNext(): void {
    this.#next.textContent = this.#isTextHidden ? 'みる' : this.#story.isLastStep ? 'おわり' : 'つぎ'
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

  async #playLine(options?: { slow: boolean }): Promise<PlayingVoice | undefined> {
    const voice = this.#voices.get(this.#line)
    return voice === undefined ? undefined : this.#player.play(voice, options)
  }

  #replay(options?: { slow: boolean }): void {
    this.#writer.finish()
    void this.#playLine(options)
  }

  #setWriting(on: boolean): void {
    this.#root.classList.toggle('writing', on)
    this.#text.ariaBusy = String(on)
  }

  #showStep(): void {
    const step = this.#story.current!
    const { line, of } = this.#story.position
    this.#count.textContent = `${line} / ${of}`
    this.#result.replaceChildren()
    if (isChoice(step)) this.#showReplies(step)
    else this.#showLine(step)
  }

  #showReplies({ replies }: Choice): void {
    this.#root.classList.add('choosing')
    this.#meaning.reset()
    const buttons = replies.map((reply) => {
      const button = document.createElement('button')
      button.type = 'button'
      const { text, words } = reply.lines[0]!
      const romaji = document.createElement('small')
      romaji.className = 'romaji'
      romaji.lang = 'ja-Latn'
      romaji.append(renderPlain(toRomaji(text, words)))
      button.append(renderPlain(text), romaji)
      button.addEventListener('click', () => this.#choose(reply))
      return { button, order: Math.random() }
    })
    buttons.sort((a, b) => a.order - b.order)
    find(this.#replies, 'div').replaceChildren(...buttons.map(({ button }) => button))
    // Not the first button: a held Enter key would press it at once.
    this.#replies.focus()
  }

  #choose(reply: Reply): void {
    this.#story.choose(reply)
    this.#root.classList.remove('choosing')
    this.#showLine(reply.lines[0]!, { justChosen: true })
  }

  #showLine(line: Line, { justChosen = false } = {}): void {
    this.#line = line
    this.#events.onLine(line)
    const canHear = this.#sound && this.#voices.has(line)
    // The player has just read a chosen reply, so there is no point in hiding it.
    const typing = line.typed || (canHear && this.#dictation && !justChosen)

    this.#root.classList.toggle('narration', !line.speaker)
    this.#root.classList.toggle('text-hidden', canHear && (typing || (this.#listenFirst && !justChosen)))
    this.#root.classList.toggle('typing', typing)
    this.#root.classList.toggle('typed', line.typed ?? false)
    this.#answer.value = ''
    this.#speaker.textContent = line.speaker ?? ''
    this.#text.replaceChildren(renderPhrases(line.text))
    this.#meaning.reset()
    this.#romaji.replaceChildren(renderPhrases(toRomaji(line.text, line.words)))
    this.#english.replaceChildren(renderPhrases(line.english))
    this.#labelNext()
    if (!this.#isTextHidden) this.#events.onRead(toPlainText(line.text))
    const voice = canHear ? this.#playLine() : undefined
    const writes = !this.#isTextHidden && !reducedMotion.matches
    this.#setWriting(writes)
    if (writes) void this.#writer.write(this.#text, voice)
    if (typing) this.#answer.focus()
    else this.#next.focus()
  }
}

export function find<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) throw new Error(`Missing element: ${selector}`)
  return element
}
