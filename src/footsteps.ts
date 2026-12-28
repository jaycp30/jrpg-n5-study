const VOLUME = 0.22
const LENGTH = 0.11

const between = (low: number, high: number) => low + Math.random() * (high - low)

/** Soft shoes on a wooden floor, made in code so there is no recording to license. */
export class Footsteps {
  on = true
  #context: AudioContext | undefined
  #noise: AudioBuffer | undefined
  #isLeft = false

  step(): void {
    if (!this.on) return
    this.#context ??= new AudioContext()
    void this.#context.resume()
    this.#isLeft = !this.#isLeft
    // The two feet sound a little different, and no two steps are the same.
    const pitch = (this.#isLeft ? 1 : 0.88) * between(0.94, 1.06)
    this.#thump(this.#context, pitch)
    this.#scuff(this.#context, pitch)
  }

  /** The hollow knock of the floorboard. */
  #thump(context: AudioContext, pitch: number): void {
    const at = context.currentTime
    const knock = new OscillatorNode(context, { type: 'sine', frequency: 150 * pitch })
    knock.frequency.exponentialRampToValueAtTime(75 * pitch, at + LENGTH)
    knock.connect(fadingOut(context, VOLUME)).connect(context.destination)
    knock.start(at)
    knock.stop(at + LENGTH)
  }

  /** The sole touching the wood. */
  #scuff(context: AudioContext, pitch: number): void {
    this.#noise ??= makeNoise(context)
    const sole = new AudioBufferSourceNode(context, { buffer: this.#noise })
    const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 900 * pitch })
    sole.connect(tone).connect(fadingOut(context, VOLUME * 0.5)).connect(context.destination)
    sole.start()
  }
}

function fadingOut(context: AudioContext, volume: number): GainNode {
  const at = context.currentTime
  const gain = new GainNode(context, { gain: 0 })
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(volume, at + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.001, at + LENGTH)
  return gain
}

function makeNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * LENGTH, context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < samples.length; index += 1) samples[index] = between(-1, 1)
  return buffer
}
