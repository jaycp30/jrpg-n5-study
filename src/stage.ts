import * as THREE from 'three'
import { Actor, approach, ease, Leaves, Prop, Puffs, type Face, type Move, type Mover } from './acting.ts'
import { InkWash } from './ink-wash.ts'
import { makeMarker, type Vector } from './models.ts'
import { distance, findPath, step, type Point, type Room } from './walking.ts'

const DIRECTION_TO_CAMERA = new THREE.Vector3(12, 11, 14)
const SPEED = 3.2
const ENTERING_SPEED = 1.7
/** One drawing takes up to 30 ms on a large window, so a screen that asks for more would not get it. */
const FRAMES_PER_SECOND = 30
const UP = new THREE.Vector3(0, 1, 0)
const QUARTER = Math.PI / 2
/** Seconds for the room to turn a quarter. */
const TURN_TIME = 0.6
/** How fast people turn on the spot, in radians a second. */
const PERSON_TURN_SPEED = 5
/** How far people turn to the player: 1 is all the way, which hides their face from the camera. */
const TURN_SHARE = 0.5
/** Milliseconds for the evening to move on by 1. From day to night takes twice as long. */
const NIGHTFALL = 1200
/** One hop, which stands in for a step, takes this many milliseconds. */
const STEP_TIME = 90 * Math.PI
/** Walking this close with the arrow keys counts as reaching someone. */
const REACH = 1.3
/** Where each arrow key leads on the floor, seen from the camera before the room is turned. */
const DIRECTIONS: Record<string, Point> = {
  ArrowUp: { x: -0.65, z: -0.76 },
  ArrowDown: { x: 0.65, z: 0.76 },
  ArrowLeft: { x: -0.76, z: 0.65 },
  ArrowRight: { x: 0.76, z: -0.65 },
}

export interface View {
  target: THREE.Vector3
  height: number
  minWidth: number
  /** Where the target sits on screen: 0 is the top, 1 is the bottom. */
  fromTop: number
  fromTopOnPhone: number
}

// Leaves the lower part of the screen free for the dialogue box.
const CLOSE_UP = { height: 11, minWidth: 8, fromTop: 0.42, fromTopOnPhone: 0.2 }

interface Spot {
  object: THREE.Object3D
  marker: THREE.Mesh
  hitArea: THREE.Mesh
  /** Where the player stands to use it. */
  stand?: Point
  /** The way it usually faces, and the way it should face now. */
  turn: number
  facing: number
}

interface Visitor {
  object: THREE.Object3D
  to: Point
  walked: number
  onArrive: () => void
}

interface Player {
  figure: THREE.Group
  room: Room
}

/** Everything on one wall. "outward" points out of the room. */
interface Wall {
  things: THREE.Group
  outward: Point
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const directionTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z)
/** The same angle, from half a turn left to half a turn right. */
const shortestTurn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

function isShown(object: THREE.Object3D): boolean {
  return object.visible && (!object.parent || isShown(object.parent))
}

/** Draws a place and the people in it. It only redraws when something changes. */
export class Stage {
  readonly #canvas: HTMLCanvasElement
  readonly #renderer: THREE.WebGLRenderer
  readonly #inkWash: InkWash
  readonly #scene = new THREE.Scene()
  readonly #camera = new THREE.OrthographicCamera()
  readonly #raycaster = new THREE.Raycaster()
  /** Everything except the lights. */
  readonly #things = new THREE.Group()
  readonly #sun = new THREE.DirectionalLight(0xffffff, Math.PI * 0.72)
  #spots: Record<string, Spot> = {}
  /** People and things that can act, by name. */
  #movers = new Map<string, { object: THREE.Object3D; mover: Mover }>()
  /** Smoke, steam and leaves, which move by themselves. */
  #loops: (Puffs | Leaves)[] = []
  #visitors: Visitor[] = []
  #walls: Wall[] = []
  /** How many quarters the camera has gone around the room. */
  #quarters = 0
  /** Where the camera is now, in radians. It is on its way while #turning is set. */
  #angle = 0
  #evening = { now: 0, goal: 0 }
  #turning: { from: number; time: number } | undefined
  readonly #wholePlace: View
  readonly #onReach: (spot: string) => void
  readonly #onStep: () => void
  readonly #keys = new Set<string>()
  #view: View
  #player: Player | undefined
  #path: Point[] = []
  #goingTo: string | undefined
  #lastFrame = 0
  /** Milliseconds since the player set off. */
  #walked = 0
  #moving = false
  #canWalk = false

  /**
   * onReach runs when a person or thing is chosen and, if there is a player, once the player is next to it.
   * onStep runs each time a foot of the player lands.
   */
  constructor(canvas: HTMLCanvasElement, wholePlace: View, onReach: (spot: string) => void, onStep = () => {}) {
    this.#canvas = canvas
    this.#wholePlace = wholePlace
    this.#view = wholePlace
    this.#onReach = onReach
    this.#onStep = onStep
    this.#renderer = new THREE.WebGLRenderer({ canvas })
    this.#renderer.shadowMap.enabled = true
    this.#renderer.autoClear = false
    this.#inkWash = new InkWash(this.#renderer)

    this.#addLights()
    this.#scene.add(this.#things)

    canvas.addEventListener('click', (event) => {
      const spot = this.#spotAt(event)
      if (spot) this.goTo(spot)
      else this.#walkTo(this.#floorAt(event))
    })
    canvas.addEventListener('pointermove', (event) => {
      canvas.style.cursor = this.#spotAt(event) ? 'pointer' : ''
    })
    new ResizeObserver(() => this.#resize()).observe(canvas)
    document.addEventListener('keydown', ({ key, target }) => {
      const isTyping = target instanceof HTMLInputElement && target.type === 'text'
      if (!(key in DIRECTIONS) || isTyping || !this.#canWalk) return
      this.#keys.add(key)
      this.#stopAt()
      this.#startMoving()
    })
    document.addEventListener('keyup', ({ key }) => this.#keys.delete(key))
    window.addEventListener('blur', () => this.#keys.clear())
    requestAnimationFrame(this.#frame)
  }

  place<Thing extends THREE.Object3D>(thing: Thing, position: Vector, turn = 0): Thing {
    thing.position.set(...position)
    thing.rotation.y = turn
    this.#things.add(thing)
    thing.traverse((part) => (part instanceof Puffs || part instanceof Leaves) && this.#loops.push(part))
    return thing
  }

  /** Adds a thing that can act. */
  addProp(name: string, thing: THREE.Object3D, position: Vector, turn = 0): THREE.Object3D {
    this.place(thing, position, turn)
    this.#movers.set(name, { object: thing, mover: new Prop(thing) })
    return thing
  }

  /** Things that are already placed and belong to one wall. They are hidden while the wall is between the camera and the room. */
  addWall(outward: Point, ...things: THREE.Object3D[]): void {
    const wall = { things: new THREE.Group().add(...things), outward }
    this.#things.add(wall.things)
    this.#walls.push(wall)
    wall.things.visible = !this.#isInFront(wall, this.#angle)
  }

  /** Turns the room by a quarter: 1 is clockwise, seen from above, and -1 is the other way. */
  turnRoom(quarters: 1 | -1): void {
    this.#turnCameraTo(this.#quarters + quarters)
  }

  /** Takes everything away, so another place can be built. */
  clear(): void {
    this.#things.traverse((thing) => {
      if (!(thing instanceof THREE.Mesh)) return
      thing.geometry.dispose()
      thing.material.uniforms?.uDrawing?.value?.dispose()
      thing.material.dispose()
    })
    this.#things.clear()
    this.#spots = {}
    this.#movers.clear()
    this.#loops = []
    this.#visitors = []
    this.#walls = []
    this.#player = undefined
  }

  /** Adds a person, or a thing to look at. */
  addSpot(name: string, object: THREE.Object3D, position: Vector, { turn = 0.6, markerHeight = 2.45, stand, face }: { turn?: number; markerHeight?: number; stand?: Point; face?: Face } = {}): void {
    const marker = makeMarker()
    marker.position.y = markerHeight
    // Wider than the figure, so it is easy to tap on a phone. Never drawn.
    const hitArea = new THREE.Mesh(new THREE.BoxGeometry(1.5, markerHeight + 0.55, 1.5))
    hitArea.position.y = (markerHeight + 0.35) / 2
    hitArea.visible = false
    object.add(marker, hitArea)
    this.place(object, position, turn)
    this.#spots[name] = { object, marker, hitArea, stand, turn, facing: turn }
    this.#movers.set(name, { object, mover: object.getObjectByName('head') ? new Actor(object, face) : new Prop(object) })
  }

  show(name: string, visible: boolean): void {
    this.#spots[name]!.object.visible = visible
  }

  addPlayer(figure: THREE.Group, { x, z }: Point, room: Room, turn = 0.6): void {
    this.place(figure, [x, 0, z], turn)
    this.#player = { figure, room }
    this.#movers.set('player', { object: figure, mover: new Actor(figure) })
    this.#canWalk = true
  }

  act(name: string, move: Move): void {
    const found = this.#movers.get(name)
    if (!found) throw new Error(`Nobody and nothing here is called "${name}"`)
    // Nobody should miss a thing that moves on a hidden wall.
    const wall = this.#walls.find(({ things }) => things === found.object.parent)
    if (move !== 'close' && wall && this.#isInFront(wall, this.#quarters * QUARTER)) this.#turnCameraTo(Math.round(this.#quarters / 4) * 4)
    if (found.mover instanceof Prop) found.mover.viewFrom(this.#cameraAngleFor(found.object))
    found.mover.act(move)
  }

  /** The person makes a gesture. */
  talk(name: string, isQuestion: boolean): void {
    const mover = this.#movers.get(name)?.mover
    if (mover instanceof Actor) mover.talk(isQuestion)
  }

  /** This person turns part of the way to the player, and everyone else turns back. */
  turnToPlayer(name?: string): void {
    for (const [other, spot] of Object.entries(this.#spots)) {
      const isTalking = other === name && this.#player && this.#movers.get(other)!.mover instanceof Actor
      const left = isTalking ? shortestTurn(directionTo(spot.object.position, this.#player!.figure.position) - spot.turn) : 0
      spot.facing = spot.turn + left * TURN_SHARE
    }
  }

  /** Everyone and everything goes back to normal, except the ones named. */
  rest(...except: string[]): void {
    for (const [name, { mover }] of this.#movers) if (!except.includes(name)) mover.rest()
  }

  /** Someone walks in from another place to their own. */
  enter(name: string, from: Point, onArrive: () => void): void {
    const { object } = this.#spots[name]!
    const { x, z } = object.position
    object.position.set(from.x, 0, from.z)
    object.rotation.y = directionTo(from, { x, z })
    object.visible = true
    this.#visitors.push({ object, to: { x, z }, walked: 0, onArrive })
  }

  /** 0 is day, 1 is late evening, when the sun is low, and 2 is night, when the lamps are lit. */
  setEvening(amount: number): void {
    this.#evening = { now: amount, goal: amount }
    this.#light()
  }

  /** The same, but it gets dark or light slowly. */
  fadeToEvening(amount: number): void {
    this.#evening.goal = amount
  }

  #light(): void {
    const evening = this.#evening.now
    this.#inkWash.setEvening(evening)
    // At night the moon shines from where the sun was last.
    const low = Math.min(1, evening)
    this.#sun.position.set(7 + 3 * low, 12 - 6 * low, 6 - 2 * low)
  }

  /** Only these can be chosen, and only these have a marker. */
  offer(...names: string[]): void {
    for (const [name, { marker }] of Object.entries(this.#spots)) marker.visible = names.includes(name)
    this.#draw()
  }

  /** Walks to a person or thing first when there is a player. */
  goTo(name: string): void {
    const { stand } = this.#spots[name]!
    if (!this.#player || !stand) {
      this.#onReach(name)
      return
    }
    this.#walkTo(stand)
    this.#goingTo = name
    if (!this.#path.length) this.#arrive()
  }

  /** Moves the camera to one person or thing, or back to the whole place. */
  focus(name?: string): void {
    const spot = name === undefined ? undefined : this.#spots[name]
    this.#view = spot ? { ...CLOSE_UP, target: spot.object.position.clone().setY(1) } : this.#wholePlace
    this.#resize()
  }

  /** Holds the player still during a conversation. */
  hold(still: boolean): void {
    this.#canWalk = this.#player !== undefined && !still
    if (!still) return
    this.#keys.clear()
    this.#stopAt()
  }

  #aim(event: MouseEvent): void {
    const bounds = this.#canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    )
    this.#raycaster.setFromCamera(pointer, this.#camera)
  }

  #spotAt(event: MouseEvent): string | undefined {
    this.#aim(event)
    const offered = Object.entries(this.#spots).filter(([, { marker }]) => marker.visible)
    const nearest = this.#raycaster.intersectObjects(offered.map(([, { hitArea }]) => hitArea))[0]
    return offered.find(([, { hitArea }]) => hitArea === nearest?.object)?.[0]
  }

  #floorAt(event: MouseEvent): Point {
    this.#aim(event)
    return this.#raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Vector3())!
  }

  #walkTo(place: Point): void {
    if (!this.#canWalk) return
    this.#goingTo = undefined
    const { figure, room } = this.#player!
    this.#path = findPath(room, figure.position, { x: place.x, z: place.z })
    if (this.#path.length) this.#startMoving()
  }

  #stopAt(): void {
    this.#path = []
    this.#goingTo = undefined
  }

  #arrive(): void {
    const name = this.#goingTo
    if (name === undefined) return
    this.#goingTo = undefined
    this.#face(this.#spots[name]!.object.position)
    this.#onReach(name)
  }

  #face(place: Point): void {
    const { position, rotation } = this.#player!.figure
    rotation.y = directionTo(position, place)
  }

  #startMoving(): void {
    if (this.#moving) return
    this.#moving = true
    this.#walked = 0
  }

  /** Runs all the time, but only draws when something moved. Browsers pause it in a hidden tab. */
  #frame = (now: number): void => {
    requestAnimationFrame(this.#frame)
    // Screens are never exactly on time, so a frame may come a little early.
    if (now - this.#lastFrame < 1000 / FRAMES_PER_SECOND - 3) return
    // After a pause, such as a hidden tab, nobody should jump ahead.
    const passed = Math.min(100, Math.max(0, now - this.#lastFrame))
    this.#lastFrame = now

    const wasMoving = this.#moving
    if (wasMoving) this.#walk(passed)
    let changed = wasMoving
    for (const { object, mover } of this.#movers.values()) if (object.visible && mover.update(passed / 1000, reducedMotion.matches)) changed = true
    for (const loop of this.#loops) if (isShown(loop) && loop.update(passed / 1000, reducedMotion.matches)) changed = true
    if (approach(this.#evening, reducedMotion.matches ? 2 : passed / NIGHTFALL)) {
      this.#light()
      changed = true
    }
    if (this.#bringIn(passed)) changed = true
    if (this.#turnPeople(passed / 1000)) changed = true
    if (this.#turnCamera(passed / 1000)) changed = true
    if (changed) this.#draw()
    if (wasMoving && !this.#moving) this.#arrive()
  }

  #bringIn(passed: number): boolean {
    if (!this.#visitors.length) return false
    for (const visitor of [...this.#visitors]) {
      const { object, to, onArrive } = visitor
      const left = distance(object.position, to)
      const reach = reducedMotion.matches ? left : (ENTERING_SPEED * passed) / 1000
      const share = left > reach ? reach / left : 1
      visitor.walked += passed
      object.position.x += (to.x - object.position.x) * share
      object.position.z += (to.z - object.position.z) * share
      object.position.y = share === 1 ? 0 : Math.abs(Math.sin((visitor.walked / STEP_TIME) * Math.PI)) * 0.07
      if (share < 1) continue
      this.#visitors.splice(this.#visitors.indexOf(visitor), 1)
      onArrive()
    }
    return true
  }

  #turnPeople(seconds: number): boolean {
    let changed = false
    for (const { object, facing } of Object.values(this.#spots)) {
      if (this.#visitors.some((visitor) => visitor.object === object)) continue
      const left = shortestTurn(facing - object.rotation.y)
      if (Math.abs(left) < 0.001) continue
      const reach = reducedMotion.matches ? Math.PI : PERSON_TURN_SPEED * seconds
      object.rotation.y += THREE.MathUtils.clamp(left, -reach, reach)
      changed = true
    }
    return changed
  }

  #turnCameraTo(quarters: number): void {
    this.#quarters = quarters
    this.#turning = { from: this.#angle, time: 0 }
  }

  #turnCamera(seconds: number): boolean {
    if (!this.#turning) return false
    this.#turning.time += seconds
    const { from, time } = this.#turning
    const share = reducedMotion.matches ? 1 : Math.min(1, time / TURN_TIME)
    this.#angle = from + (this.#quarters * QUARTER - from) * ease(share)
    if (share === 1) this.#turning = undefined
    this.#aimCamera()
    return true
  }

  /** Whether the wall would be between the room and a camera at this angle. */
  #isInFront({ outward }: Wall, angle: number): boolean {
    const { x, z } = DIRECTION_TO_CAMERA.clone().applyAxisAngle(UP, angle)
    return outward.x * x + outward.z * z > 0
  }

  /** Things on a wall stay flat against it, so for them the camera never moves. */
  #cameraAngleFor(object: THREE.Object3D): number {
    return object.parent === this.#things ? shortestTurn(this.#angle) : 0
  }

  #aimCamera(): void {
    const { target } = this.#view
    this.#camera.position.copy(DIRECTION_TO_CAMERA).applyAxisAngle(UP, this.#angle).add(target)
    this.#camera.lookAt(target)
    for (const wall of this.#walls) wall.things.visible = !this.#isInFront(wall, this.#angle)
    for (const { object, mover } of this.#movers.values()) {
      if (mover instanceof Prop) mover.viewFrom(this.#cameraAngleFor(object))
    }
  }

  #walk(passed: number): void {
    const { figure, room } = this.#player!
    let reach = (SPEED * passed) / 1000
    const steps = Math.floor(this.#walked / STEP_TIME)
    this.#walked += passed
    if (Math.floor(this.#walked / STEP_TIME) > steps) this.#onStep()

    if (this.#keys.size) {
      const way = new THREE.Vector3()
      for (const key of this.#keys) way.add(new THREE.Vector3(DIRECTIONS[key]!.x, 0, DIRECTIONS[key]!.z))
      way.applyAxisAngle(UP, this.#quarters * QUARTER)
      const length = Math.hypot(way.x, way.z)
      if (length > 0.01) {
        this.#face({ x: figure.position.x + way.x, z: figure.position.z + way.z })
        const next = step(room, figure.position, (way.x / length) * reach, (way.z / length) * reach)
        figure.position.set(next.x, 0, next.z)
        this.#goingTo = Object.keys(this.#spots).find((name) => {
          const { marker, object } = this.#spots[name]!
          return marker.visible && distance(object.position, figure.position) < REACH
        })
        if (this.#goingTo) this.#keys.clear()
      }
    }
    while (this.#path.length && reach > 0) {
      const next = this.#path[0]!
      const left = distance(figure.position, next)
      if (left > 0.001) this.#face(next)
      const share = left > reach ? reach / left : 1
      figure.position.x += (next.x - figure.position.x) * share
      figure.position.z += (next.z - figure.position.z) * share
      if (share === 1) this.#path.shift()
      reach -= left
    }

    this.#moving = this.#keys.size > 0 || this.#path.length > 0
    // A small hop and sway stand in for steps.
    const sway = this.#moving ? Math.sin((this.#walked / STEP_TIME) * Math.PI) : 0
    figure.position.y = Math.abs(sway) * 0.07
    figure.rotation.z = sway * 0.04
  }

  #draw(): void {
    this.#inkWash.render(this.#scene, this.#camera)
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas
    if (!width || !height) return
    const aspect = width / height
    const { height: minHeight, minWidth } = this.#view
    const fromTop = aspect < 1 ? this.#view.fromTopOnPhone : this.#view.fromTop
    const viewHeight = Math.max(minHeight, minWidth / aspect)

    this.#aimCamera()
    this.#camera.top = viewHeight * fromTop
    this.#camera.bottom = this.#camera.top - viewHeight
    this.#camera.right = (viewHeight * aspect) / 2
    this.#camera.left = -this.#camera.right
    // The camera sits inside the square, so buildings beside it need a negative near plane.
    this.#camera.near = -50
    this.#camera.far = 100
    this.#camera.updateProjectionMatrix()

    const pixelRatio = Math.min(window.devicePixelRatio, 2)
    this.#renderer.setPixelRatio(pixelRatio)
    this.#renderer.setSize(width, height, false)
    this.#inkWash.setSize(width, height, pixelRatio, height / viewHeight)
    this.#draw()
  }

  #addLights(): void {
    // Only light and shade come from here. The colours are in the paint.
    const sun = this.#sun
    sun.position.set(7, 12, 6)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.03
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 })
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9a9a, Math.PI * 0.4), sun)
  }
}
