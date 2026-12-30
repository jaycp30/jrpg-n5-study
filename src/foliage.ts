import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

type Vector = [x: number, y: number, z: number]

/** Always gives the same numbers for the same seed, so a tree looks the same on every visit. */
function randomFrom(seed: number): () => number {
  let state = Math.floor(seed * 1000) | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** A closed, bumpy ball. "at" changes the bumps, so that two clumps side by side differ. */
function bumpyBall(radius: number, at: Vector): THREE.BufferGeometry {
  const sphere = new THREE.IcosahedronGeometry(radius, 8)
  // Without these, corners in the same place can join, which makes the surface smooth.
  sphere.deleteAttribute('normal')
  sphere.deleteAttribute('uv')
  const ball = mergeVertices(sphere)
  const points = ball.getAttribute('position')
  const point = new THREE.Vector3()
  for (let i = 0; i < points.count; i += 1) {
    point.fromBufferAttribute(points, i)
    const [x, y, z] = point.toArray().map((value, axis) => (value / radius) * 4 + at[axis]! * 3) as Vector
    point.multiplyScalar(1 + 0.09 * (Math.sin(x * 1.7 + y) + Math.sin(y * 2.1 + z) + Math.sin(z * 1.9 + x)))
    points.setXYZ(i, ...point.toArray())
  }
  ball.computeVertexNormals()
  return ball.toNonIndexed()
}

/** The eight sides of one flat, pointed leaf: long in x, wide in y, thin in z. */
const LEAF = new THREE.OctahedronGeometry(1).toNonIndexed().getAttribute('position')

/**
 * A clump of leaves: a bumpy ball covered in single leaves, which give it a ragged edge.
 * Each leaf has the normal of the ball below it. With its own, the ink wash would draw a line around every leaf.
 * The first UV number is how light a leaf is, from 0 to 1.
 */
export function leafyGeometry(radius: number, at: Vector, flatness = 1): THREE.BufferGeometry {
  const random = randomFrom(at[0] * 7.3 + at[1] * 13.7 + at[2] * 29.1 + radius * 101)
  const ball = bumpyBall(radius * 0.88, at)
  const ballPoints = ball.getAttribute('position')
  const ballNormals = ball.getAttribute('normal')
  const positions = [...ballPoints.array]
  const normals = [...ballNormals.array]
  const uvs = Array.from({ length: ballPoints.count }, () => [0.4, 0]).flat()

  const length = 0.07 + radius * 0.1
  // Enough leaves to cover about half of the ball.
  const count = Math.round((2 * Math.PI * radius ** 2) / (length * length * 0.9))
  const corner = new THREE.Vector3()
  const place = new THREE.Vector3()
  const out = new THREE.Vector3()
  const matrix = new THREE.Matrix4()
  for (let leaf = 0; leaf < count; leaf += 1) {
    const under = Math.floor(random() * ballPoints.count)
    place.fromBufferAttribute(ballPoints, under)
    out.fromBufferAttribute(ballNormals, under)
    // Leaves point down and outwards, each a little differently.
    const face = out.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.2, random() - 0.5).multiplyScalar(0.9)).normalize()
    const along = new THREE.Vector3(random() - 0.5, -0.7, random() - 0.5).addScaledVector(out, 0.5).projectOnPlane(face).normalize()
    matrix.makeBasis(along, new THREE.Vector3().crossVectors(face, along), face).setPosition(place.addScaledVector(out, length * 0.25))
    const size = length * (0.75 + 0.5 * random())
    const lightness = random()
    for (let i = 0; i < LEAF.count; i += 1) {
      corner.fromBufferAttribute(LEAF, i).multiply(new THREE.Vector3(size, size * 0.5, size * 0.12)).applyMatrix4(matrix)
      positions.push(...corner.toArray())
      normals.push(...out.toArray())
      uvs.push(lightness, 0)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  return geometry.scale(1, flatness, 1)
}
