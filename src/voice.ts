const SLOW_RATE = 0.7

const files = import.meta.glob<string>('../content/voice/**/*.mp3', { query: '?url', import: 'default', eager: true })

/** Audio addresses for one conversation, in line order. */
export function voicesFor(conversation: string): string[] {
  return Object.keys(files)
    .filter((path) => path.startsWith(`../content/voice/${conversation}/`))
    .sort()
    .map((path) => files[path]!)
}

export class VoicePlayer {
  readonly #audio = new Audio()

  async play(url: string, { slow = false } = {}): Promise<void> {
    this.#audio.src = url
    this.#audio.playbackRate = slow ? SLOW_RATE : 1
    try {
      await this.#audio.play()
    } catch (error) {
      const interrupted = error instanceof DOMException && error.name === 'AbortError'
      if (!interrupted) throw error
    }
  }

  stop(): void {
    this.#audio.pause()
  }
}
