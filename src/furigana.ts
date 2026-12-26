export interface Segment {
  text: string
  reading?: string
}

/** Splits "{紙|かみ}を 見た" style markup into plain and annotated segments. */
export function parseFurigana(markup: string): Segment[] {
  const segments: Segment[] = []
  const addPlain = (text: string) => {
    if (/[{}|]/.test(text)) throw new Error(`Broken furigana markup: ${markup}`)
    if (text) segments.push({ text })
  }

  let position = 0
  for (const match of markup.matchAll(/\{([^{}|]+)\|([^{}|]+)\}/g)) {
    addPlain(markup.slice(position, match.index))
    segments.push({ text: match[1]!, reading: match[2]! })
    position = match.index + match[0].length
  }
  addPlain(markup.slice(position))
  return segments
}

export function renderFurigana(markup: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const { text, reading } of parseFurigana(markup)) {
    if (!reading) {
      fragment.append(text)
      continue
    }
    const ruby = document.createElement('ruby')
    const rt = document.createElement('rt')
    rt.textContent = reading
    ruby.append(text, rt)
    fragment.append(ruby)
  }
  return fragment
}
