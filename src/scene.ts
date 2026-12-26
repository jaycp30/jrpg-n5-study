import * as THREE from 'three'
import { InkWash } from './ink-wash.ts'
import {
  box,
  makeCafe,
  makeCrate,
  makeHaru,
  makeLampPost,
  makeMarker,
  makeMenuBoard,
  makeMomo,
  makePlainShop,
  makePot,
  makeStationery,
  makeSweets,
  makeTable,
  makeTetsu,
  makeTree,
  makeWoman,
  type Vector,
} from './models.ts'

const DIRECTION_TO_CAMERA = new THREE.Vector3(12, 11, 14)

interface View {
  target: THREE.Vector3
  height: number
  minWidth: number
  /** Where the target sits on screen: 0 is the top, 1 is the bottom. */
  fromTop: number
  fromTopOnPhone: number
}

const SQUARE: View = { target: new THREE.Vector3(-2.2, 0, -0.7), height: 15, minWidth: 20, fromTop: 0.5, fromTopOnPhone: 0.5 }
// Leaves the lower part of the screen free for the dialogue box.
const CLOSE_UP = { height: 11, minWidth: 8, fromTop: 0.42, fromTopOnPhone: 0.2 }

interface Person {
  figure: THREE.Group
  marker: THREE.Mesh
  hitArea: THREE.Mesh
}

/** The town square. It only redraws when something changes. */
export class TownScene {
  readonly #canvas: HTMLCanvasElement
  readonly #renderer: THREE.WebGLRenderer
  readonly #inkWash: InkWash
  readonly #scene = new THREE.Scene()
  readonly #camera = new THREE.OrthographicCamera()
  readonly #raycaster = new THREE.Raycaster()
  readonly #people: Record<string, Person>
  #view = SQUARE

  constructor(canvas: HTMLCanvasElement, onTalk: (person: string) => void) {
    this.#canvas = canvas
    this.#renderer = new THREE.WebGLRenderer({ canvas })
    this.#renderer.shadowMap.enabled = true
    this.#renderer.autoClear = false
    this.#inkWash = new InkWash(this.#renderer)

    this.#addLights()
    this.#addGround()
    this.#addShops()
    this.#people = {
      'blank-notice': this.#addPerson(makeWoman(), [-0.2, 0.2, -1]),
      stationery: this.#addPerson(makeTetsu(), [4.3, 0.2, -1]),
      sweets: this.#addPerson(makeMomo(), [-2.9, 0.2, 1.4]),
      cafe: this.#addPerson(makeHaru(), [-2.7, 0.2, 4.2]),
    }

    canvas.addEventListener('click', (event) => {
      const person = this.#personAt(event)
      if (person) onTalk(person)
    })
    canvas.addEventListener('pointermove', (event) => {
      canvas.style.cursor = this.#personAt(event) ? 'pointer' : ''
    })
    new ResizeObserver(() => this.#resize()).observe(canvas)
  }

  /** Moves the camera to one person, or back to the whole square. */
  focus(name?: string): void {
    const person = name === undefined ? undefined : this.#people[name]
    this.#view = person ? { ...CLOSE_UP, target: person.figure.position.clone().setY(1) } : SQUARE
    for (const { marker } of Object.values(this.#people)) marker.visible = !person
    this.#resize()
  }

  #personAt(event: MouseEvent): string | undefined {
    const bounds = this.#canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    )
    this.#raycaster.setFromCamera(pointer, this.#camera)
    const nearest = this.#raycaster.intersectObjects(Object.values(this.#people).map(({ hitArea }) => hitArea))[0]
    return Object.keys(this.#people).find((name) => this.#people[name]!.hitArea === nearest?.object)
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
    this.#inkWash.render(this.#scene, this.#camera)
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

  #addGround(): void {
    this.#scene.add(
      box([14.3, 0.5, 13.7], 0xa98863, [-0.9, -0.6, 0.8], { pattern: 'grain', scale: 0.4 }),
      box([14.6, 0.3, 14], 0xdcc8a0, [-0.9, -0.1, 0.8], { pattern: 'stones', scale: 0.55 }),
      makePot(1, 0xc67f5d, 0x7c9c5d, [0.75, 0.2, -1.75]),
      makePot(1.2, 0x7f97a0, 0x88a765, [5.55, 0.2, -1.8]),
      makePot(1, 0xb9715a, 0x97b56f, [-3.8, 0.2, -1.35]),
    )
    this.#place(makeLampPost(), [1.35, 0.2, -1.75])
    this.#place(makeTree(), [-5.3, 0.2, -3.9])
    this.#place(makeTree(), [5.3, 0.2, 6.4], 1.2)
    this.#place(makeCrate(), [2.6, 0.2, -1.9], 0.2)
  }

  #addShops(): void {
    this.#place(makePlainShop(), [-1.4, 0.2, -4])
    this.#place(makeStationery(), [3.4, 0.2, -4])
    this.#place(makeSweets(), [-6, 0.2, 0.4], Math.PI / 2)
    this.#place(makeCafe(), [-6, 0.2, 5.2], Math.PI / 2)
    this.#place(makeTable(), [-3.1, 0.2, 6.3])
    this.#place(makeMenuBoard(), [-3.6, 0.2, 7.35], 0.9)
  }

  #place(thing: THREE.Object3D, position: Vector, turn = 0): void {
    thing.position.set(...position)
    thing.rotation.y = turn
    this.#scene.add(thing)
  }

  #addPerson(figure: THREE.Group, position: Vector): Person {
    const marker = makeMarker()
    marker.position.y = 2.45
    // Wider than the figure, so it is easy to tap on a phone. Never drawn.
    const hitArea = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3, 1.5))
    hitArea.position.y = 1.4
    hitArea.visible = false
    figure.add(marker, hitArea)
    this.#place(figure, position, 0.6)
    return { figure, marker, hitArea }
  }
}
