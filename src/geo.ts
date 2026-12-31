export type Point = [number, number]
export type Road = [
  string,
  'major' | 'minor' | 'local' | 'lane' | 'highway' | 'rail' | 'path',
  number,
  number[],
]
export interface City {
  buildings: [number, number[]][]
  roads: Road[]
  trees: [number, number, number][]
  water: number[][]
  parks: number[][]
  bounds: [number, number, number, number]
}
export interface Paving {
  roads: number[][][]
  sidewalks: number[][][]
  poles: [number, number, 'light' | 'both' | 'signal' | 'pedestrian'][]
  streetcar: number[][]
}
export function geo(x: number, z: number): Point {
  return [43.64885 - z / 111110, x / 80650 - 79.37325]
}
export function distanceToSegment(x: number, z: number, a: number, b: number, c: number, d: number) {
  const dx = c - a,
    dz = d - b
  const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - a - t * dx, z - b - t * dz)
}
export function inside(r: number[], x: number, z: number, pad = 0) {
  let hit = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const a = r[i],
      b = r[i + 1],
      c = r[j],
      d = r[j + 1]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit
    if (pad && distanceToSegment(x, z, a, b, c, d) < pad) return true
  }
  return hit
}
export function extent(r: number[]) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity,
    area = 0
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const x = r[i],
      z = r[i + 1]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, z)
    bottom = Math.max(bottom, z)
    area += r[j] * z - x * r[j + 1]
  }
  return { left, top, right, bottom, x: (left + right) / 2, z: (top + bottom) / 2, area: area / 2 }
}
export function random(seed: number) {
  let state = (seed * 11391) | 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

const grid = 24
const key = (x: number, z: number) => Math.floor(x / grid) + 4096 * Math.floor(z / grid)
export class Walkable {
  private obstacles = new Map<number, number[][]>()
  private inactive = new Set<number[]>()
  setActive(rings: number[][], active: boolean) {
    for (const ring of rings) {
      if (active) this.inactive.delete(ring)
      else this.inactive.add(ring)
    }
  }
  private limits: City['bounds']
  constructor(bounds: City['bounds']) {
    this.limits = bounds
  }
  add(r: number[]) {
    const { left, right, top, bottom } = extent(r)
    for (let x = left - 0.5; x <= right + grid + 0.5; x += grid) {
      for (let z = top - 0.5; z <= bottom + grid + 0.5; z += grid) {
        const k = key(x, z)
        let bucket = this.obstacles.get(k)
        if (!bucket) {
          bucket = []
          this.obstacles.set(k, bucket)
        }
        bucket.push(r)
      }
    }
  }
  blocked(x: number, z: number) {
    const [l, t, r, b] = this.limits
    if (x < l + 2 || x > r - 2 || z < t + 2 || z > b - 2) return true
    const bucket = this.obstacles.get(key(x, z))
    if (bucket)
      for (const ring of bucket) if (!this.inactive.has(ring) && inside(ring, x, z, 0.29)) return true
    return false
  }
  move(x: number, z: number, dx: number, dz: number): Point {
    const n = Math.ceil(Math.hypot(dx, dz) / 0.2)
    for (let i = 0; i < n; i++) {
      if (!this.blocked(x + dx / n, z)) x += dx / n
      if (!this.blocked(x, z + dz / n)) z += dz / n
    }
    return [x, z]
  }
  nearest(x: number, z: number): Point | undefined {
    if (!this.blocked(x, z)) return [x, z]
    for (let d = 1; d <= 65; d += 1.5)
      for (let i = 0; i < 24; i++) {
        const a = x + Math.cos((i * Math.PI) / 12) * d,
          b = z + Math.sin((i * Math.PI) / 12) * d
        if (!this.blocked(a, b)) return [a, b]
      }
  }
}
export const places = [
  { label: 'Gooderham Building', area: 'Old Town', x: -29.5, z: 36.95, yaw: 258, pitch: 8 },
  { label: 'King & Bay', area: 'Financial District', x: -551, z: 29, yaw: 248, pitch: 14 },
  { label: 'Union Station', area: 'Front Street West', x: -614, z: 345, yaw: 162, pitch: 7 },
  { label: 'CN Tower', area: 'Bremner Boulevard', x: -968, z: 755.2, yaw: 292, pitch: 48 },
  { label: 'Nathan Phillips Square', area: 'City Hall', x: -818, z: -356, yaw: 344, pitch: 11 },
  { label: 'St. Lawrence Market', area: 'Front Street East', x: 110, z: -59, yaw: 159, pitch: 14 },
  { label: 'Harbourfront', area: 'Simcoe WaveDeck', x: -912.5, z: 1095.3, yaw: 195, pitch: -4 },
]

function namedStreet([name, kind]: Road) {
  return name && kind !== 'lane' && kind !== 'path' && kind !== 'rail'
}

function streetWithin(roads: Road[], x: number, z: number, distance: number) {
  let label: string | undefined
  for (const road of roads) {
    if (!namedStreet(road)) continue
    const [name, , , r] = road
    for (let i = 2; i < r.length; i += 2) {
      const d = distanceToSegment(x, z, r[i - 2], r[i - 1], r[i], r[i + 1])
      if (d < distance) {
        distance = d
        label = name
      }
    }
  }
  return label
}

export function nearestStreet(roads: Road[], x: number, z: number) {
  return streetWithin(roads, x, z, Infinity) ?? 'Downtown Toronto'
}

// Index once for a directory, where a single keystroke can request 30 street labels.
// Padding each road by one cell includes every candidate closer than that cell's width.
// Append in survey order so a tie at a junction still picks the first road.
export function streetLookup(roads: Road[]) {
  const size = 64
  const cell = (v: number) => Math.floor(v / size)
  const bins = new Map<number, Road[]>()
  for (const road of roads) {
    if (!namedStreet(road)) continue
    const { left, right, top, bottom } = extent(road[3])
    for (let i = cell(left) - 1; i <= cell(right) + 1; i++) {
      for (let j = cell(top) - 1; j <= cell(bottom) + 1; j++) {
        const id = i + 4096 * j
        const list = bins.get(id)
        if (list) list.push(road)
        else bins.set(id, [road])
      }
    }
  }
  return (x: number, z: number) => {
    const local = bins.get(cell(x) + 4096 * cell(z))
    return (local && streetWithin(local, x, z, size)) ?? nearestStreet(roads, x, z)
  }
}
