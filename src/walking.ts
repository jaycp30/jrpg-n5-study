export interface Point {
  x: number
  z: number
}

/** A rectangle on the floor. The position is its centre. */
export interface Area extends Point {
  width: number
  depth: number
}

export interface Room {
  floor: Area
  /** Furniture. Nobody can stand here. */
  blocked: Area[]
}

const BODY = 0.3
const STEP = 0.25

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

const isInside = ({ x, z }: Point, area: Area, margin: number) =>
  Math.abs(x - area.x) < area.width / 2 + margin && Math.abs(z - area.z) < area.depth / 2 + margin

export const isFree = ({ floor, blocked }: Room, point: Point): boolean =>
  isInside(point, floor, -BODY) && !blocked.some((area) => isInside(point, area, BODY))

/** Takes one step, and slides along furniture instead of stopping. */
export function step(room: Room, from: Point, dx: number, dz: number): Point {
  const options = [{ x: from.x + dx, z: from.z + dz }, { x: from.x + dx, z: from.z }, { x: from.x, z: from.z + dz }]
  return options.find((point) => isFree(room, point)) ?? from
}

function isStraightWayFree(room: Room, from: Point, to: Point): boolean {
  const steps = Math.ceil(distance(from, to) / 0.05)
  for (let i = 1; i <= steps; i += 1) {
    if (!isFree(room, { x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps })) return false
  }
  return true
}

/** The corners to walk through to get as close as possible to a place. */
export function findPath(room: Room, from: Point, to: Point): Point[] {
  if (distance(from, to) < 0.01) return []
  const key = ({ x, z }: Point) => `${Math.round((x - from.x) / STEP)},${Math.round((z - from.z) / STEP)}`
  const cameFrom = new Map<string, Point | undefined>([[key(from), undefined]])
  const queue = [from]
  let closest = from
  for (const point of queue) {
    if (distance(point, to) < distance(closest, to)) closest = point
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = { x: point.x + dx * STEP, z: point.z + dz * STEP }
      if (cameFrom.has(key(next)) || !isFree(room, next)) continue
      cameFrom.set(key(next), point)
      queue.push(next)
    }
  }

  const steps: Point[] = []
  for (let point: Point | undefined = closest; point; point = cameFrom.get(key(point))) steps.unshift(point)
  if (isFree(room, to) && isStraightWayFree(room, closest, to)) steps.push(to)

  const corners: Point[] = []
  let here = 0
  while (here < steps.length - 1) {
    let next = steps.length - 1
    while (next > here + 1 && !isStraightWayFree(room, steps[here]!, steps[next]!)) next -= 1
    corners.push(steps[next]!)
    here = next
  }
  return corners
}
