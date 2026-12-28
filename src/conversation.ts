import type { Move } from './acting.ts'

export interface Line {
  /** Left out for narration. */
  speaker?: string
  text: string
  /** The same line in kana, or partly, for a kanji that VOICEVOX misreads. */
  say?: string
  /** Words in each numbered phrase, as keys of content/words.json. */
  words: string[]
  english: string
  /** The player types this line after hearing it, with the English on screen. */
  typed?: true
  /** What people and things do while this line is on screen, by name. The player is "player". */
  moves?: Record<string, Move>
}

export interface Reply {
  /** What the player says, then the reaction. */
  lines: Line[]
  /** This reply misunderstands the question, so the player chooses once more after the reaction. */
  again?: boolean
}

export interface Choice {
  replies: Reply[]
}

export interface Conversation {
  lines: (Line | Choice)[]
}

export const isChoice = (step: Line | Choice): step is Choice => 'replies' in step

/** Every line, with all replies in the order they are written. Voice files use this order. */
export const allLines = ({ lines }: Conversation): Line[] =>
  lines.flatMap((step) => (isChoice(step) ? step.replies.flatMap((reply) => reply.lines) : step))

/** Follows one path through a conversation. */
export class Story {
  readonly #steps: (Line | Choice)[]
  /** Lines from misunderstandings. They do not count as progress. */
  readonly #detours = new Set<Line | Choice>()
  #index = 0

  constructor({ lines }: Conversation) {
    this.#steps = [...lines]
  }

  get current(): Line | Choice | undefined {
    return this.#steps[this.#index]
  }

  get isLastStep(): boolean {
    return this.#index === this.#steps.length - 1
  }

  /** Which line this is, and how many lines the whole path has. */
  get position(): { line: number; of: number } {
    const count = (steps: (Line | Choice)[]) =>
      steps.reduce((sum, step) => sum + (this.#detours.has(step) ? 0 : isChoice(step) ? step.replies[0]!.lines.length : 1), 0)
    return { line: count(this.#steps.slice(0, this.#index)) + 1, of: count(this.#steps) }
  }

  next(): void {
    this.#index += 1
  }

  /** Replaces the current choice with the lines of one reply. */
  choose({ lines, again }: Reply): void {
    const choice = this.current
    if (!choice || !isChoice(choice)) throw new Error('There is nothing to choose here')
    if (again) for (const line of lines) this.#detours.add(line)
    this.#steps.splice(this.#index, 1, ...lines, ...(again ? [choice] : []))
  }
}
