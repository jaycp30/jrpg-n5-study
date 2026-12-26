import * as THREE from 'three'

const VIEW_HEIGHT = 13.5
const MIN_VIEW_WIDTH = 11
const INK = 0x3a3230

/** Placeholder street corner. It only redraws when something changes. */
export class StreetScene {
  readonly #canvas: HTMLCanvasElement
  readonly #renderer: THREE.WebGLRenderer
  readonly #scene = new THREE.Scene()
  readonly #camera = new THREE.OrthographicCamera()
  readonly #raycaster = new THREE.Raycaster()
  readonly #woman: THREE.Group
  readonly #marker: THREE.Mesh

  constructor(canvas: HTMLCanvasElement, onTalk: () => void) {
    this.#canvas = canvas
    this.#renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.#renderer.shadowMap.enabled = true
    this.#scene.background = new THREE.Color(0xf3ead9)

    this.#camera.position.set(12, 11, 14)
    this.#camera.lookAt(0, 0.3, 0)

    this.#addLights()
    this.#addStreet()
    this.#addShop()
    this.#woman = makeWoman()
    this.#woman.position.set(1.6, 0.2, 1.3)
    this.#marker = makeMarker()
    this.#marker.position.set(1.6, 2.75, 1.3)
    this.#scene.add(this.#woman, this.#marker)

    canvas.addEventListener('click', (event) => {
      if (this.#isOverWoman(event)) onTalk()
    })
    canvas.addEventListener('pointermove', (event) => {
      canvas.style.cursor = this.#isOverWoman(event) ? 'pointer' : ''
    })
    new ResizeObserver(() => this.#resize()).observe(canvas)
  }

  setMarkerVisible(visible: boolean): void {
    this.#marker.visible = visible
    this.#render()
  }

  #isOverWoman(event: MouseEvent): boolean {
    const bounds = this.#canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    )
    this.#raycaster.setFromCamera(pointer, this.#camera)
    return this.#raycaster.intersectObjects([this.#woman, this.#marker]).length > 0
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas
    if (!width || !height) return
    const aspect = width / height
    const viewHeight = Math.max(VIEW_HEIGHT, MIN_VIEW_WIDTH / aspect)

    this.#camera.top = viewHeight / 2
    this.#camera.bottom = -viewHeight / 2
    this.#camera.right = (viewHeight * aspect) / 2
    this.#camera.left = -this.#camera.right
    this.#camera.updateProjectionMatrix()

    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.#renderer.setSize(width, height, false)
    this.#render()
  }

  #render(): void {
    this.#renderer.render(this.#scene, this.#camera)
  }

  #addLights(): void {
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.4)
    sun.position.set(5, 12, 9)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.normalBias = 0.03
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 })
    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0xcbb9a0, 1.6), sun)
  }

  #addStreet(): void {
    this.#scene.add(
      box([13, 0.4, 13], 0xb9b3a8, [0, -0.4, 0]),
      box([10, 0.2, 8.5], 0xd9cfbc, [-1.5, 0, -2.25]),
      box([0.16, 3.6, 0.16], 0x5b6660, [3, 0.2, 1.6]),
      box([0.5, 0.5, 0.5], 0xf6dc9a, [3, 3.8, 1.6]),
      box([1.3, 0.5, 0.5], 0xa9714f, [-4.2, 0.2, 0.7]),
      box([1.1, 0.5, 0.35], 0x7f9b6c, [-4.2, 0.7, 0.7]),
    )
  }

  #addShop(): void {
    this.#scene.add(
      box([5.6, 3.4, 4.2], 0xead9b8, [-1.4, 0.2, -2.4]),
      box([6.1, 0.35, 4.7], 0x7d5a4b, [-1.4, 3.6, -2.4]),
      box([5.6, 0.18, 1.1], 0xc4685a, [-1.4, 2.6, 0.2]),
      box([1.2, 2.1, 0.12], 0x8a6248, [0.4, 0.2, -0.28]),
      box([2.4, 1.3, 0.12], 0xa9c6cc, [-2.3, 0.9, -0.28]),
      box([2.4, 0.6, 0.12], 0xf7f1e3, [-1.4, 2.9, -0.26]),
      box([2.2, 2.4, 3.2], 0xc9d0c0, [-5.3, 0.2, -3]),
      box([2.5, 0.3, 3.5], 0x66736d, [-5.3, 2.6, -3]),
    )
  }
}

type Vector = [x: number, y: number, z: number]

/** A box with ink outlines. The position is the centre of its base. */
function box(size: Vector, color: number, [x, y, z]: Vector): THREE.Mesh {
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

function makeWoman(): THREE.Group {
  const body = solid(new THREE.CylinderGeometry(0.22, 0.46, 1.3, 20), 0x5f7f94)
  body.position.y = 0.65
  const head = solid(new THREE.SphereGeometry(0.31, 24, 16), 0xf2cfae)
  head.position.y = 1.55
  const hair = solid(new THREE.SphereGeometry(0.35, 24, 16), 0x4a3831)
  hair.position.set(-0.05, 1.63, -0.09)
  const paper = box([0.5, 0.62, 0.03], 0xffffff, [0.12, 0.72, 0.52])
  paper.rotation.x = -0.35

  const woman = new THREE.Group()
  woman.add(body, head, hair, paper)
  woman.rotation.y = 0.55
  return woman
}

function makeMarker(): THREE.Mesh {
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.17, 0.34, 4),
    new THREE.MeshBasicMaterial({ color: 0xc4453a }),
  )
  marker.rotation.x = Math.PI
  return marker
}
