import coffee from '../content/sounds/coffee.mp3?url'
import door from '../content/sounds/door.mp3?url'
import page from '../content/sounds/page.mp3?url'
import star from '../content/sounds/star.mp3?url'
import type { Move } from './acting.ts'

const VOLUME = 0.3

/** Which sound a move makes, written as "name:move". */
const SOUNDS: Record<string, string> = { 'door:open': door, 'coffee:shake': coffee, 'paper:show': page, 'phone:shake': star }

/** Short sounds of the things in the room, quiet enough to stay under a voice. */
export class Sounds {
  readonly #playing = new Audio()
  #on = true
  #context: AudioContext | undefined

  set on(on: boolean) {
    this.#on = on
    if (!on) this.#playing.pause()
  }

  play(name: string, move: Move): void {
    const sound = SOUNDS[`${name}:${move}`]
    if (!sound || !this.#on) return
    this.#prepare()
    this.#playing.src = sound
    this.#playing.play().catch((error) => {
      const interrupted = error instanceof DOMException && error.name === 'AbortError'
      if (!interrupted) console.error('The sound could not play', error)
    })
  }

  // iPhones ignore the volume of an audio element, so it is set here instead.
  #prepare(): void {
    if (this.#context) return
    this.#context = new AudioContext()
    this.#context.createMediaElementSource(this.#playing).connect(new GainNode(this.#context, { gain: VOLUME })).connect(this.#context.destination)
  }
}
