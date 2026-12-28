import type { Face } from './acting.ts'

/** The address of each person's pictures, by face. A person without pictures has no portrait. */
export type Pictures = Record<string, Partial<Record<Face, string>>>

/** Large pictures of the people in a conversation: the player on the left, the other person on the right. */
export class Portraits {
  readonly #root: HTMLElement
  readonly #figures: Map<string, HTMLElement>

  constructor(root: HTMLElement, pictures: Pictures) {
    this.#root = root
    this.#figures = new Map(Object.entries(pictures).map(([name, faces]) => [name, makeFigure(name, faces)]))
    root.replaceChildren(...this.#figures.values())
  }

  /** Shows these people with these faces. Everyone else fades out. */
  show(faces: Record<string, Face>, speaking: string): void {
    // Without a portrait there, the dialogue box would point at nobody.
    if (this.#figures.has(speaking)) this.#root.dataset.speaking = speaking === 'player' ? 'left' : 'right'
    else delete this.#root.dataset.speaking
    for (const [name, figure] of this.#figures) {
      const face = faces[name]
      figure.classList.toggle('here', face !== undefined)
      figure.classList.toggle('speaking', name === speaking)
      if (face) showFace(figure, face)
    }
  }

  hide(): void {
    delete this.#root.dataset.speaking
    for (const figure of this.#figures.values()) figure.classList.remove('here', 'speaking')
  }
}

/** All faces are loaded at once, so a change of face never flashes. */
function makeFigure(name: string, faces: Partial<Record<Face, string>>): HTMLElement {
  const figure = document.createElement('figure')
  figure.dataset.person = name
  figure.className = name === 'player' ? 'left' : 'right'
  figure.innerHTML = '<svg class="marks" viewBox="0 0 40 50"><path d="M30 15l-9-15M20 37l-14-9M14 51l-14-1" /></svg>'
  for (const [face, address] of Object.entries(faces)) {
    const picture = new Image()
    picture.src = address
    picture.alt = ''
    picture.dataset.face = face
    figure.append(picture)
  }
  showFace(figure, 'calm')
  return figure
}

/** Without a picture of this face, the calm one stands in, or else the first one there is. */
function showFace(figure: HTMLElement, face: Face): void {
  const pictures = [...figure.querySelectorAll('img')]
  const chosen = pictures.find((picture) => picture.dataset.face === face) ?? pictures.find((picture) => picture.dataset.face === 'calm') ?? pictures[0]
  for (const picture of pictures) picture.hidden = picture !== chosen
}
