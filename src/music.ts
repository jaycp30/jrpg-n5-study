import track from '../content/music/coffee-house-bump.mp3?url'

const VOLUME = 0.25
const VOLUME_UNDER_VOICE = 0.08
/** Seconds to wait after a voice, so the music does not rise between two lines. */
const PAUSE_AFTER_VOICE = 0.8

/** Background music that repeats, and gets quieter while someone speaks. */
export class Music {
  readonly #audio = new Audio()
  #volume: GainNode | undefined
  #on = true
  #isSpeaking = false

  constructor() {
    this.#audio.preload = 'none'
    this.#audio.loop = true
    this.#audio.src = track
    document.addEventListener('visibilitychange', () => this.#update())
  }

  set on(on: boolean) {
    this.#on = on
    this.#update()
  }

  /** Call this from a click, because browsers block sound before one. */
  start(): void {
    if (this.#volume) return
    // iPhones ignore the volume of an audio element, so it is set here instead.
    const context = new AudioContext()
    this.#volume = new GainNode(context, { gain: this.#isSpeaking ? VOLUME_UNDER_VOICE : VOLUME })
    context.createMediaElementSource(this.#audio).connect(this.#volume).connect(context.destination)
    this.#update()
  }

  set speaking(isSpeaking: boolean) {
    if (isSpeaking === this.#isSpeaking) return
    this.#isSpeaking = isSpeaking
    if (!this.#volume) return
    const { gain, context } = this.#volume
    gain.cancelScheduledValues(context.currentTime)
    if (isSpeaking) gain.setTargetAtTime(VOLUME_UNDER_VOICE, context.currentTime, 0.1)
    else gain.setTargetAtTime(VOLUME, context.currentTime + PAUSE_AFTER_VOICE, 0.5)
  }

  #update(): void {
    if (!this.#volume) return
    if (!this.#on || document.hidden) {
      this.#audio.pause()
      return
    }
    void (this.#volume.context as AudioContext).resume()
    this.#audio.play().catch((error) => {
      const interrupted = error instanceof DOMException && error.name === 'AbortError'
      if (!interrupted) console.error('The music could not play', error)
    })
  }
}
