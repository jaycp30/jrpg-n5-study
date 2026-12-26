import glossary from '../content/glossary.json'

export interface Meaning {
  reading?: string
  meaning: string
  note?: string
}

const words = glossary.words as Record<string, Meaning>

/** Shows the words inside a phrase when the phrase is clicked. */
export class MeaningPanel {
  readonly #panel: HTMLElement
  readonly #text: HTMLElement
  readonly #wordsIn: (phraseId: number) => string

  constructor(panel: HTMLElement, text: HTMLElement, wordsIn: (phraseId: number) => string) {
    this.#panel = panel
    this.#text = text
    this.#wordsIn = wordsIn

    text.addEventListener('click', (event) => this.#toggle(event))
    text.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      event.stopPropagation()
      this.#toggle(event)
    })
  }

  /** Call this after a new line is shown. */
  reset(): void {
    this.#panel.hidden = true
    for (const phrase of this.#phrases()) {
      phrase.role = 'button'
      phrase.tabIndex = 0
      phrase.ariaExpanded = 'false'
    }
  }

  #phrases(): HTMLElement[] {
    return [...this.#text.querySelectorAll<HTMLElement>('[data-phrase]')]
  }

  #toggle(event: Event): void {
    const phrase = event.target instanceof Element && event.target.closest<HTMLElement>('[data-phrase]')
    if (!phrase || !document.getSelection()?.isCollapsed) return
    const opening = phrase.ariaExpanded !== 'true'
    for (const other of this.#phrases()) other.ariaExpanded = String(opening && other === phrase)
    this.#panel.hidden = !opening
    if (opening) this.#show(this.#wordsIn(Number(phrase.dataset.phrase)))
  }

  #show(keys: string): void {
    const rows = keys.split(' ').flatMap((key) => {
      const word = words[key]
      if (!word) throw new Error(`"${key}" is not in content/glossary.json`)
      const term = document.createElement('dt')
      term.textContent = key.replace(/#\d+$/, '') + (word.reading ? `（${word.reading}）` : '')
      const meaning = document.createElement('dd')
      meaning.lang = 'en'
      meaning.textContent = word.meaning
      if (word.note) {
        const note = document.createElement('span')
        note.className = 'note'
        note.textContent = word.note
        meaning.append(note)
      }
      return [term, meaning]
    })
    this.#panel.querySelector('dl')!.replaceChildren(...rows)
  }
}
