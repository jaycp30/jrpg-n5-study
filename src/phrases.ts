import { renderFurigana } from './furigana.ts'

export interface Phrase {
  /** Shared by a Japanese phrase and its English. Missing when there is no match. */
  id?: number
  markup: string
}

/** Splits "[1:これ]を [2:{読|よ}む]" style markup into numbered phrases and plain text. */
export function parsePhrases(markup: string): Phrase[] {
  const phrases: Phrase[] = []
  const addPlain = (text: string) => {
    if (/[[\]]/.test(text)) throw new Error(`Broken phrase markup: ${markup}`)
    if (text) phrases.push({ markup: text })
  }

  let position = 0
  for (const match of markup.matchAll(/\[(\d):([^[\]]+)\]/g)) {
    addPlain(markup.slice(position, match.index))
    phrases.push({ id: Number(match[1]), markup: match[2]! })
    position = match.index + match[0].length
  }
  addPlain(markup.slice(position))
  return phrases
}

export function renderPhrases(markup: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const { id, markup: phrase } of parsePhrases(markup)) {
    if (id === undefined) {
      fragment.append(renderFurigana(phrase))
      continue
    }
    const span = document.createElement('span')
    span.className = `phrase-${id}`
    span.append(renderFurigana(phrase))
    fragment.append(span)
  }
  return fragment
}
