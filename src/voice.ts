const SLOW_RATE = 0.7

const files = import.meta.glob<string>('../content/voice/**/*.mp3', { query: '?url', import: 'default', eager: true })

/** Audio addresses for one conversation, in line order. */
export function voicesFor(conversation: string): string[] {
  return Object.keys(files)
    .filter((path) => path.startsWith(`../content/voice/${conversation}/`))
    .sort()
    .map((path) => files[path]!)
}

export interface PlayingVoice {
  seconds: number
  /** How many seconds have been heard. */
  position: () => number
}

export class VoicePlayer {
  readonly #audio = new Audio()

  /** onSpeaking runs with true when a voice starts and with false when it stops. */
  constructor(onSpeaking: (isSpeaking: boolean) => void) {
    this.#audio.addEventListener('playing', () => onSpeaking(true))
    for (const end of ['pause', 'ended', 'error']) this.#audio.addEventListener(end, () => onSpeaking(false))
  }

  /** Resolves once the voice starts, or with nothing if it cannot play. */
  async play(url: string, { slow = false } = {}): Promise<PlayingVoice | undefined> {
    this.#audio.src = url
    this.#audio.playbackRate = slow ? SLOW_RATE : 1
    try {
      await this.#audio.play()
      return { seconds: this.#audio.duration, position: () => this.#audio.currentTime }
    } catch (error) {
      const interrupted = error instanceof DOMException && error.name === 'AbortError'
      if (!interrupted) console.error('The voice could not play', error)
      return undefined
    }
  }

  stop(): void {
    this.#audio.pause()
  }
}
