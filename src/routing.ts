import { extent, inside, type Point, type Road } from './geo.ts'

type Vertex = { point: Point; neighbours: Vertex[] }
type Edge = [Vertex, Vertex]
type Snap = { point: Point; edge: Edge }
type Step = { vertex: Vertex; previous?: Step; length: number; estimate: number }

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

// A* starts at either end of the first edge. At either end of the last
// edge the straight-line estimate is the exact cost to finish that edge.
function shortest(start: Snap, finish: Snap) {
  const best = new Map<Vertex, number>()
  const open: Step[] = []
  function visit(vertex: Vertex, previous?: Step) {
    const length = (previous?.length ?? 0) + distance(previous?.vertex.point ?? start.point, vertex.point)
    if (length >= (best.get(vertex) ?? Infinity)) return
    best.set(vertex, length)
    const estimate = length + distance(vertex.point, finish.point)
    // Keep the lowest estimate at the end of the small street frontier.
    let i = open.length
    while (i && open[i - 1].estimate < estimate) i--
    open.splice(i, 0, { vertex, previous, length, estimate })
  }
  for (const vertex of start.edge) visit(vertex)
  for (let step = open.pop(); step; step = open.pop()) {
    if (step.length !== best.get(step.vertex)) continue
    if (finish.edge.includes(step.vertex)) return step
    for (const next of step.vertex.neighbours) visit(next, step)
  }
}

// Water is solid in the walking model. A road or an approach can cross
// a narrow slip even with both endpoints on land.
function shoreline(water: number[][]) {
  const polygons = water.map((ring) => ({ ring, ...extent(ring) }))
  return ([x, z]: Point, [u, v]: Point) => {
    for (const { ring, left, right, top, bottom } of polygons) {
      if (
        Math.max(x, u) < left ||
        Math.min(x, u) > right ||
        Math.max(z, v) < top ||
        Math.min(z, v) > bottom
      )
        continue
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const dx = ring[i] - ring[j],
          dz = ring[i + 1] - ring[j + 1]
        const det = (u - x) * dz - (v - z) * dx
        if (!det) continue
        const a = ring[j] - x,
          b = ring[j + 1] - z
        const t = (a * dz - b * dx) / det
        if (t < 0 || t > 1) continue
        const s = (a * (v - z) - b * (u - x)) / det
        if (s >= 0 && s <= 1) return true
      }
    }
    return false
  }
}

export function createRouter(roads: Road[], water: number[][] = []) {
  const crossesWater = shoreline(water)
  const edges: Edge[] = []
  const vertices = new Map<string, Vertex>()
  // Survey junctions share coordinates. Crossing lines alone do not
  // establish a connection, e.g. at an overpass.
  function vertex(x: number, z: number) {
    const key = `${x},${z}`
    let node = vertices.get(key)
    if (!node) {
      node = { point: [x, z], neighbours: [] }
      vertices.set(key, node)
    }
    return node
  }
  for (const [name, kind, , line] of roads) {
    if (kind === 'rail' || kind === 'highway' || name.endsWith(' Ramp')) continue
    for (let i = 2; i < line.length; i += 2) {
      const a = vertex(line[i - 2], line[i - 1]),
        b = vertex(line[i], line[i + 1])
      if (a === b || crossesWater(a.point, b.point)) continue
      a.neighbours.push(b)
      b.neighbours.push(a)
      edges.push([a, b])
    }
  }

  function snap(pin: Point) {
    if (!pin.every(Number.isFinite) || water.some((ring) => inside(ring, ...pin))) return
    let best: Snap | undefined
    let limit = 65 ** 2 // Match the maximum search radius for landing.
    for (const edge of edges) {
      const [x, z] = edge[0].point,
        [u, v] = edge[1].point
      const dx = u - x,
        dz = v - z
      const t = Math.max(0, Math.min(1, ((pin[0] - x) * dx + (pin[1] - z) * dz) / (dx * dx + dz * dz)))
      const px = x + t * dx,
        pz = z + t * dz
      const d2 = (pin[0] - px) ** 2 + (pin[1] - pz) ** 2
      if (d2 > limit) continue
      const point: Point = d2 < 1e-12 ? pin : [px, pz]
      if (crossesWater(pin, point)) continue
      limit = d2
      best = { point, edge }
    }
    return best
  }

  return (from: Point, to: Point): Point[] | undefined => {
    const start = snap(from)
    if (!start) return
    if (distance(from, to) === 0) return [from]
    const finish = snap(to)
    if (!finish) return
    const path = [to, finish.point]
    if (start.edge !== finish.edge) {
      let step = shortest(start, finish)
      if (!step) return
      for (; step; step = step.previous) path.push([...step.vertex.point])
    }
    path.push(start.point, from)
    return path.reverse().filter((p, i, points) => !i || distance(points[i - 1], p) > 1e-6)
  }
}
