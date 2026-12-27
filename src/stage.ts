import * as THREE from 'three'
import { InkWash } from './ink-wash.ts'
import { makeMarker, type Vector } from './models.ts'
import { distance, findPath, step, type Point, type Room } from './walking.ts'

const DIRECTION_TO_CAMERA = new THREE.Vector3(12, 11, 14)
const SPEED = 3.2
/** Walking this close with the arrow keys counts as reaching someone. */
const REACH = 1.3
/** Where each arrow key leads on the floor, seen from the camera. */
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
}

interface Player {
  figure: THREE.Group
  room: Room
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
  #spots: Record<string, Spot> = {}
  readonly #wholePlace: View
  readonly #onReach: (spot: string) => void
  readonly #keys = new Set<string>()
  #view: View
  #player: Player | undefined
  #path: Point[] = []
  #goingTo: string | undefined
  #lastFrame = 0
  #moving = false
  #canWalk = false

  /** onReach runs when a person or thing is chosen and, if there is a player, once the player is next to it. */
  constructor(canvas: HTMLCanvasElement, wholePlace: View, onReach: (spot: string) => void) {
    this.#canvas = canvas
    this.#wholePlace = wholePlace
    this.#view = wholePlace
    this.#onReach = onReach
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
      if (!(key in DIRECTIONS) || target instanceof HTMLInputElement || !this.#canWalk) return
      this.#keys.add(key)
      this.#stopAt()
      this.#startMoving()
    })
    document.addEventListener('keyup', ({ key }) => this.#keys.delete(key))
    window.addEventListener('blur', () => this.#keys.clear())
  }

  place(thing: THREE.Object3D, position: Vector, turn = 0): void {
    thing.position.set(...position)
    thing.rotation.y = turn
    this.#things.add(thing)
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
    this.#player = undefined
  }

  /** Adds a person, or a thing to look at. */
  addSpot(name: string, object: THREE.Object3D, position: Vector, { turn = 0.6, markerHeight = 2.45, stand }: { turn?: number; markerHeight?: number; stand?: Point } = {}): void {
    const marker = makeMarker()
    marker.position.y = markerHeight
    // Wider than the figure, so it is easy to tap on a phone. Never drawn.
    const hitArea = new THREE.Mesh(new THREE.BoxGeometry(1.5, markerHeight + 0.55, 1.5))
    hitArea.position.y = (markerHeight + 0.35) / 2
    hitArea.visible = false
    object.add(marker, hitArea)
    this.place(object, position, turn)
    this.#spots[name] = { object, marker, hitArea, stand }
  }

  show(name: string, visible: boolean): void {
    this.#spots[name]!.object.visible = visible
  }

  addPlayer(figure: THREE.Group, { x, z }: Point, room: Room, turn = 0.6): void {
    this.place(figure, [x, 0, z], turn)
    this.#player = { figure, room }
    this.#canWalk = true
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

  #face({ x, z }: Point): void {
    const { position, rotation } = this.#player!.figure
    rotation.y = Math.atan2(x - position.x, z - position.z)
  }

  #startMoving(): void {
    if (this.#moving) return
    this.#moving = true
    this.#lastFrame = performance.now()
    requestAnimationFrame(this.#move)
  }

  #move = (now: number): void => {
    const { figure, room } = this.#player!
    // After a pause, such as a hidden tab, the player should not jump ahead.
    let reach = SPEED * Math.min(0.1, Math.max(0, now - this.#lastFrame) / 1000)
    this.#lastFrame = now

    if (this.#keys.size) {
      const way = [...this.#keys].map((key) => DIRECTIONS[key]!).reduce((sum, { x, z }) => ({ x: sum.x + x, z: sum.z + z }), { x: 0, z: 0 })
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
    figure.position.y = this.#moving ? Math.abs(Math.sin(now / 90)) * 0.07 : 0
    figure.rotation.z = this.#moving ? Math.sin(now / 90) * 0.04 : 0
    this.#draw()
    if (this.#moving) requestAnimationFrame(this.#move)
    else this.#arrive()
  }

  #draw(): void {
    this.#inkWash.render(this.#scene, this.#camera)
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas
    if (!width || !height) return
    const aspect = width / height
    const { target, height: minHeight, minWidth } = this.#view
    const fromTop = aspect < 1 ? this.#view.fromTopOnPhone : this.#view.fromTop
    const viewHeight = Math.max(minHeight, minWidth / aspect)

    this.#camera.position.copy(target).add(DIRECTION_TO_CAMERA)
    this.#camera.lookAt(target)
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
    this.#inkWash.setCentre(0.5, 1 - fromTop)
    this.#draw()
  }

  #addLights(): void {
    // Only light and shade come from here. The colours are in the paint.
    const sun = new THREE.DirectionalLight(0xffffff, Math.PI * 0.72)
    sun.position.set(7, 12, 6)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.03
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 })
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9a9a, Math.PI * 0.4), sun)
  }
}
