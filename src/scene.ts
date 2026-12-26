import * as THREE from 'three'

const DIRECTION_TO_CAMERA = new THREE.Vector3(12, 11, 14)
const INK = 0x3a3230

interface View {
  target: THREE.Vector3
  height: number
  minWidth: number
  /** Where the target sits on screen: 0 is the top, 1 is the bottom. */
  fromTop: number
}

const SQUARE: View = { target: new THREE.Vector3(-2.2, 0, -0.7), height: 15, minWidth: 20, fromTop: 0.5 }
// Leaves the lower part of the screen free for the dialogue box.
const CLOSE_UP = { height: 11, minWidth: 8, fromTop: 0.3 }

type Vector = [x: number, y: number, z: number]

interface Person {
  figure: THREE.Group
  marker: THREE.Mesh
  hitArea: THREE.Mesh
}

/** Placeholder town square. It only redraws when something changes. */
export class TownScene {
  readonly #canvas: HTMLCanvasElement
  readonly #renderer: THREE.WebGLRenderer
  readonly #scene = new THREE.Scene()
  readonly #camera = new THREE.OrthographicCamera()
  readonly #raycaster = new THREE.Raycaster()
  readonly #people: Record<string, Person>
  #view = SQUARE

  constructor(canvas: HTMLCanvasElement, onTalk: (person: string) => void) {
    this.#canvas = canvas
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.#renderer.shadowMap.enabled = true
    this.#scene.background = new THREE.Color(0xf3ead9)

    this.#addLights()
    this.#addGround()
    this.#addShops()
    this.#people = {
      'blank-notice': this.#addPerson([-0.2, 0.2, -1], { clothes: 0x5f7f94, hair: 0x4a3831, holding: box([0.5, 0.62, 0.03], 0xffffff) }),
      stationery: this.#addPerson([4.3, 0.2, -1], { clothes: 0x6d6a4c, hair: 0xd8d4cb, holding: box([0.32, 0.2, 0.16], 0xf4f4f0) }),
      sweets: this.#addPerson([-2.9, 0.2, 1.4], { clothes: 0xd98f8f, hair: 0x8a5a3c, holding: makeCake() }),
      cafe: this.#addPerson([-2.7, 0.2, 4.2], { clothes: 0x4f6b57, hair: 0x2f2b2e, holding: makeCup() }),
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
    const { target, height: minHeight, minWidth, fromTop } = this.#view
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

    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.#renderer.setSize(width, height, false)
    this.#renderer.render(this.#scene, this.#camera)
  }

  #addLights(): void {
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.4)
    sun.position.set(5, 12, 9)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.03
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 })
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0xcbb9a0, 1.6), sun)
  }

  #addGround(): void {
    this.#scene.add(
      box([14.6, 0.4, 14], 0xb9b3a8, [-0.9, -0.4, 0.8]),
      box([14, 0.2, 13.4], 0xd9cfbc, [-0.9, 0, 0.8]),
      box([0.16, 3.4, 0.16], 0x5b6660, [1, 0.2, -1.9]),
      box([0.5, 0.5, 0.5], 0xf6dc9a, [1, 3.6, -1.9]),
    )
  }

  #addShops(): void {
    const plain = makeShop({ wall: 0xead9b8, roof: 0x7d5a4b, awning: 0xc4685a })
    plain.position.set(-1.4, 0.2, -4)

    const stationery = makeShop({ wall: 0xd5d9d0, roof: 0x55646e, awning: 0xe0b354 })
    stationery.position.set(3.4, 0.2, -4)
    const pencil = new THREE.Group()
    pencil.add(box([2, 0.24, 0.14], 0xe7b93f), box([0.25, 0.24, 0.14], 0xd98f8f, [-1.12, 0, 0]), box([0.25, 0.14, 0.12], 0x3a3230, [1.12, 0.05, 0]))
    pencil.position.set(0, 2.55, 1.82)
    stationery.add(pencil)

    const sweets = makeShop({ wall: 0xf0d9d3, roof: 0x9a5f63, awning: 0xf3f0e6 })
    sweets.position.set(-6, 0.2, 0.4)
    const cake = makeCake()
    cake.scale.setScalar(1.8)
    cake.position.set(0, 2.45, 1.95)
    sweets.add(cake)

    const cafe = makeShop({ wall: 0xc9d0c0, roof: 0x4c5a50, awning: 0x4f7a63 })
    cafe.position.set(-6, 0.2, 5.2)
    const table = new THREE.Group()
    const cup = makeCup()
    cup.position.set(0, 0.8, 0)
    table.add(box([0.12, 0.7, 0.12], 0x5b4a40), box([0.9, 0.1, 0.9], 0x9a7350, [0, 0.7, 0]), box([0.5, 0.45, 0.5], 0x7d5a4b, [-0.95, 0, 0]), cup)
    table.position.set(-1, 0, 2.7)
    cafe.add(table)

    for (const shop of [sweets, cafe]) shop.rotation.y = Math.PI / 2
    this.#scene.add(plain, stationery, sweets, cafe)
  }

  #addPerson(position: Vector, look: Look): Person {
    const figure = makeFigure(look)
    const marker = makeMarker()
    marker.position.y = 2.55
    // Wider than the figure, so it is easy to tap on a phone. Never drawn.
    const hitArea = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3, 1.5))
    hitArea.position.y = 1.4
    hitArea.visible = false
    figure.add(marker, hitArea)
    figure.position.set(...position)
    this.#scene.add(figure)
    return { figure, marker, hitArea }
  }
}

/** A box with ink outlines. The position is the centre of its base. */
function box(size: Vector, color: number, [x, y, z]: Vector = [0, 0, 0]): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(...size)
  const mesh = solid(geometry, color)
  mesh.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: INK }),
  ))
  mesh.position.set(x, y + size[1] / 2, z)
  return mesh
}

function solid(geometry: THREE.BufferGeometry, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }))
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** A shop whose front faces +z. */
function makeShop({ wall, roof, awning }: { wall: number; roof: number; awning: number }): THREE.Group {
  const shop = new THREE.Group()
  shop.add(
    box([4.2, 3, 3.4], wall),
    box([4.6, 0.3, 3.8], roof, [0, 3, 0]),
    box([4.2, 0.16, 0.9], awning, [0, 2.25, 2.1]),
    box([1, 1.9, 0.1], 0x8a6248, [1.2, 0, 1.7]),
    box([1.9, 1.1, 0.1], 0xa9c6cc, [-0.7, 0.75, 1.7]),
  )
  return shop
}

interface Look {
  clothes: number
  hair: number
  holding: THREE.Object3D
}

function makeFigure({ clothes, hair, holding }: Look): THREE.Group {
  const body = solid(new THREE.CylinderGeometry(0.22, 0.46, 1.3, 20), clothes)
  body.position.y = 0.65
  const head = solid(new THREE.SphereGeometry(0.31, 24, 16), 0xf2cfae)
  head.position.y = 1.55
  const hairCap = solid(new THREE.SphereGeometry(0.35, 24, 16), hair)
  hairCap.position.set(-0.05, 1.63, -0.09)
  const hands = new THREE.Group()
  hands.add(holding)
  hands.position.set(0.12, 0.72, 0.52)

  const figure = new THREE.Group()
  figure.add(body, head, hairCap, hands)
  figure.rotation.y = 0.55
  return figure
}

function makeCake(): THREE.Group {
  const cake = new THREE.Group()
  const cherry = solid(new THREE.SphereGeometry(0.07, 12, 8), 0xc4453a)
  cherry.position.y = 0.35
  cake.add(box([0.44, 0.16, 0.34], 0xe9c98f), box([0.44, 0.12, 0.34], 0xfffaf0, [0, 0.16, 0]), cherry)
  return cake
}

function makeCup(): THREE.Group {
  const cup = new THREE.Group()
  const side = solid(new THREE.CylinderGeometry(0.16, 0.12, 0.24, 16), 0xfffaf0)
  side.position.y = 0.12
  const coffee = solid(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), 0x4a3024)
  coffee.position.y = 0.24
  cup.add(side, coffee)
  return cup
}

function makeMarker(): THREE.Mesh {
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.17, 0.34, 4),
    new THREE.MeshBasicMaterial({ color: 0xc4453a }),
  )
  marker.rotation.x = Math.PI
  return marker
}
