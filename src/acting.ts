import * as THREE from 'three'

export const FACES = ['calm', 'happy', 'sad', 'surprised'] as const
export type Face = (typeof FACES)[number]
/** A face is for a person. The rest are for things. */
export type Move = Face | 'shake' | 'show' | 'open' | 'close'

export interface Mover {
  /** Moves on by this many seconds, and tells whether the picture changed. "still" is for people who prefer less motion. */
  update(seconds: number, still: boolean): boolean
  act(move: Move): void
  /** Goes back to normal when a line is over. */
  rest(): void
}

const BLINK = 0.13
const GESTURE = 1.3
const PUFFS_PER_SECOND = 12

const between = (low: number, high: number) => low + Math.random() * (high - low)
const nextBlink = () => between(2, 6)

/** Moves a person made by makePerson. */
export class Actor implements Mover {
  readonly #head: THREE.Object3D
  readonly #arms: THREE.Object3D[]
  readonly #faces: THREE.Object3D[]
  readonly #lean: number
  readonly #usualFace: Face
  #untilBlink = nextBlink()
  #gesture: { kind: 'hand' | 'tilt'; side: 0 | 1; time: number } | undefined
  #side: 0 | 1 = 0
  #changed = false

  constructor(person: THREE.Object3D, usualFace: Face = 'calm') {
    this.#head = person.getObjectByName('head')!
    this.#arms = person.getObjectsByProperty('name', 'arm')
    this.#faces = FACES.map((face) => person.getObjectByName(face)!)
    this.#lean = this.#head.rotation.x
    this.#usualFace = usualFace
    this.rest()
  }

  act(move: Move): void {
    if (!this.#faces.some(({ name }) => name === move)) throw new Error(`A person cannot do "${move}"`)
    for (const face of this.#faces) face.visible = face.name === move
    this.#changed = true
  }

  rest(): void {
    this.act(this.#usualFace)
  }

  /** Tilts the head for a question. Otherwise lifts a hand, or nods if both hands are full. */
  talk(isQuestion: boolean): void {
    this.#side = this.#side ? 0 : 1
    this.#gesture = { kind: isQuestion ? 'tilt' : 'hand', side: this.#side, time: 0 }
  }

  update(seconds: number, still: boolean): boolean {
    const changed = this.#changed
    this.#changed = false
    if (still) return changed
    const blinked = this.#blink(seconds)
    const moved = this.#gesticulate(seconds)
    return changed || blinked || moved
  }

  #blink(seconds: number): boolean {
    const wasOpen = this.#untilBlink > 0
    this.#untilBlink -= seconds
    if (this.#untilBlink < -BLINK) this.#untilBlink = nextBlink()
    const isOpen = this.#untilBlink > 0
    if (isOpen === wasOpen) return false
    for (const face of this.#faces) {
      for (const eye of face.children.filter(({ name }) => name === 'eye')) {
        eye.scale.y = isOpen ? 1 : 0.15
        // The eyes are drawn below the middle of the head, so squeezing them would also move them up.
        eye.position.y = isOpen ? 0 : -0.02
      }
    }
    return true
  }

  #gesticulate(seconds: number): boolean {
    if (!this.#gesture) return false
    this.#gesture.time += seconds
    const { kind, side, time } = this.#gesture
    const share = Math.min(1, time / GESTURE)
    const amount = Math.sin(Math.PI * share)
    const arm = this.#arms[side]
    if (kind === 'tilt') this.#head.rotation.z = (side ? 0.2 : -0.2) * amount
    else if (arm) arm.rotation.x = -0.75 * amount + 0.12 * amount * Math.sin(time * 14)
    this.#head.rotation.x = this.#lean + (kind === 'hand' ? 0.1 * Math.sin(time * 7) * amount : 0)
    if (share === 1) this.#gesture = undefined
    return true
  }
}

/** How far a thing moves towards you when it is shown. */
export interface Showing {
  lift: number
  grow: number
}

/** Moves a thing. It can hold parts named "leaf" (of a door), "writing" (seen once it was shown) and "steam". */
export class Prop implements Mover {
  readonly #object: THREE.Object3D
  readonly #position: THREE.Vector3
  readonly #tilt: number
  readonly #turn: number
  #cameraAngle = 0
  readonly #showing: Showing
  #shaking = 0
  #shown = { now: 0, goal: 0 }
  #opened = { now: 0, goal: 0 }

  constructor(object: THREE.Object3D) {
    this.#object = object
    this.#position = object.position.clone()
    this.#tilt = object.rotation.z
    this.#turn = object.rotation.y
    this.#showing = object.userData.showing ?? { lift: 0, grow: 1.3 }
    this.#setVisible('steam', false)
    this.#setVisible('writing', false)
  }

  act(move: Move): void {
    if (move === 'shake') this.#shaking = 1
    else if (move === 'show') {
      this.#shown.goal = 1
      this.#setVisible('writing', true)
    } else if (move === 'open' || move === 'close') this.#opened.goal = move === 'open' ? 1 : 0
    else throw new Error(`A thing cannot do "${move}"`)
  }

  /** The angle the camera has gone around, so that a thing which is shown faces it. */
  viewFrom(angle: number): void {
    this.#cameraAngle = angle
    this.#face()
  }

  rest(): void {
    this.#shown.goal = 0
    this.#opened.goal = 0
  }

  update(seconds: number, still: boolean): boolean {
    const step = still ? 1 : seconds
    const shown = approach(this.#shown, step * 2.5)
    const opened = approach(this.#opened, step * 2.5)
    const shook = this.#shaking > 0
    if (!shown && !opened && !shook) return false

    this.#shaking = Math.max(0, this.#shaking - step / 1.4)
    const show = ease(this.#shown.now)
    this.#object.position.y = this.#position.y + this.#showing.lift * show
    this.#object.scale.setScalar(1 + (this.#showing.grow - 1) * show)
    this.#face()
    this.#object.rotation.z = this.#tilt + 0.09 * this.#shaking * Math.sin(this.#shaking * 60)
    this.#setVisible('steam', this.#shaking > 0)
    const leaf = this.#object.getObjectByName('leaf')
    if (leaf) leaf.rotation.y = 1.5 * ease(this.#opened.now)
    return true
  }

  #face(): void {
    this.#object.rotation.y = this.#turn + this.#cameraAngle * ease(this.#shown.now)
  }

  #setVisible(name: string, visible: boolean): void {
    const found = this.#object.getObjectByName(name)
    if (found) found.visible = visible
  }
}

export const ease = (share: number) => share * share * (3 - 2 * share)

export function approach(value: { now: number; goal: number }, step: number): boolean {
  if (value.now === value.goal) return false
  const left = value.goal - value.now
  value.now = Math.abs(left) <= step ? value.goal : value.now + Math.sign(left) * step
  return true
}

/** One gust passes through the place in this many seconds, and then it is calm again. */
const GUST_EVERY = 9
const GUST_LENGTH = 3
const SWAYS_PER_SECOND = 8

/** How strong the wind is, from 0 to 1. Things further along the way feel the same gust later. */
export function windAt(time: number, along: number): number {
  const sinceGust = (((time - 1.5 - along * 0.12) % GUST_EVERY) + GUST_EVERY) % GUST_EVERY
  return sinceGust < GUST_LENGTH ? Math.sin((Math.PI * sinceGust) / GUST_LENGTH) ** 2 : 0
}

/** Clumps of leaves that move in the wind. In between gusts nothing has to be drawn. */
export class Leaves extends THREE.Group {
  readonly #places: THREE.Vector3[]
  #time = 0
  #sinceStep = 0
  #wasMoving = false

  constructor(clumps: THREE.Object3D[]) {
    super()
    this.add(...clumps)
    this.#places = clumps.map(({ position }) => position.clone())
  }

  update(seconds: number, still: boolean): boolean {
    if (still) return false
    this.#time += seconds
    this.#sinceStep += seconds
    if (this.#sinceStep < 1 / SWAYS_PER_SECOND) return false
    this.#sinceStep = 0
    const along = this.getWorldPosition(new THREE.Vector3()).x
    let isMoving = false
    this.children.forEach((clump, index) => {
      const place = this.#places[index]!
      const wind = windAt(this.#time, along + place.x)
      const sway = wind * (0.6 + 0.4 * Math.sin(this.#time * 5 + index * 1.7))
      clump.position.set(place.x + 0.07 * sway, place.y - 0.025 * sway, place.z)
      clump.rotation.z = -0.07 * sway
      if (wind > 0) isMoving = true
    })
    // One more drawing after the gust puts every leaf back in its place.
    const changed = isMoving || this.#wasMoving
    this.#wasMoving = isMoving
    return changed
  }
}

/** Smoke or steam. Each puff grows, rises and shrinks away. */
export class Puffs extends THREE.Group {
  readonly #height: number
  #time = 0
  #sinceStep = 0

  constructor(puffs: THREE.Object3D[], height: number) {
    super()
    this.add(...puffs)
    this.#height = height
    this.#arrange()
  }

  /** A few steps a second look hand-drawn, and cost less than moving all the time. */
  update(seconds: number, still: boolean): boolean {
    if (still) return false
    this.#sinceStep += seconds
    if (this.#sinceStep < 1 / PUFFS_PER_SECOND) return false
    this.#time += this.#sinceStep
    this.#sinceStep = 0
    this.#arrange()
    return true
  }

  #arrange(): void {
    this.children.forEach((puff, index) => {
      const age = (this.#time / 2.8 + index / this.children.length) % 1
      puff.position.set(0.09 * Math.sin(age * 7 + index * 2), age * this.#height, 0)
      puff.scale.setScalar(Math.sin(Math.PI * (0.12 + 0.8 * age)) * (0.6 + 0.5 * age))
    })
  }
}
