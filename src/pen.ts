/** High enough to notice while music plays. */
const VOLUME = 0.26
const MAX_STROKES = 4

/** The scratch of a pen on paper, made from noise so there is no recording to license. */
export class Pen {
  on = true
  #context: BaseAudioContext | undefined
  #paper: AudioBuffer | undefined

  constructor(context?: BaseAudioContext) {
    this.#context = context
  }

  /** Writes one short stroke per beat, starting now. */
  write(beats: number): void {
    if (!this.on) return
    this.#context ??= new AudioContext()
    if (this.#context instanceof AudioContext) void this.#context.resume()
    let at = this.#context.currentTime
    for (let stroke = 0; stroke < Math.min(beats, MAX_STROKES); stroke += 1) {
      const length = between(0.06, 0.11)
      this.#stroke(this.#context, at, length)
      at += length + between(0.01, 0.03)
    }
  }

  #stroke(context: BaseAudioContext, at: number, length: number): void {
    this.#paper ??= makePaper(context)
    const noise = new AudioBufferSourceNode(context, { buffer: this.#paper, playbackRate: between(0.8, 1.25) })
    const tone = new BiquadFilterNode(context, { type: 'bandpass', frequency: between(2600, 4600), Q: 0.8 })
    const volume = new GainNode(context, { gain: 0 })
    const peak = VOLUME * between(0.6, 1)
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(peak, at + length * 0.25)
    volume.gain.linearRampToValueAtTime(peak * 0.6, at + length * 0.7)
    volume.gain.linearRampToValueAtTime(0, at + length)
    noise.connect(tone).connect(volume).connect(context.destination)
    noise.start(at, between(0, this.#paper.duration - 0.3), length + 0.02)
  }
}

const between = (low: number, high: number) => low + Math.random() * (high - low)

/** Noise that keeps catching, like a nib on rough paper. */
function makePaper(context: BaseAudioContext): AudioBuffer {
  const { sampleRate } = context
  const buffer = context.createBuffer(1, sampleRate * 2, sampleRate)
  const samples = buffer.getChannelData(0)
  const grainLength = Math.round(sampleRate / 350)
  let grain = 1
  for (let index = 0; index < samples.length; index += 1) {
    if (index % grainLength === 0) grain = between(0.15, 1)
    samples[index] = between(-1, 1) * grain
  }
  return buffer
}
