import * as T from 'three'
import { cornerObstacles } from './corner.ts'
import { eastFootprints } from './east.ts'
import { flatironFootprint, flatironPatio } from './flatiron.ts'
import { type City, distanceToSegment, extent, inside, type Paving, random } from './geo.ts'
import { worksFootprint } from './retail.ts'
import { frontTrees } from './trees.ts'
import { visitors } from './visitors.ts'

const near = 2.65,
  far = 108
const jackets = [
  0x384453, 0x1e364f, 0x132237, 0x554b45, 0x9b5745, 0xac8d5f, 0x254539, 0xdbc4a3, 0x992838, 0x32383f,
  0x1b1e24, 0x4d2636, 0x24262c, 0xe4d9c4, 0x58738b, 0x80928d, 0x9b6642, 0x46464a, 0xb8b2a9, 0x30575d,
  0xdb7231, 0xe9e3d6, 0x272832, 0xb4ccdf, 0xb2746d, 0xe8e5df,
]
const trousers = [0x444852, 0x1e2833, 0x272935, 0x282a2e, 0x896f57, 0x25364e, 0x46596c, 0x212125, 0x3c3738]
const complexions = [0xe4af8c, 0x815139, 0xc28562, 0xdb9877, 0xd9a684, 0xa4694a, 0x693926, 0xf1b895]
const hair = [
  0x281b15, 0x48352a, 0x211a1c, 0x151519, 0x774c31, 0x321f19, 0x494245, 0x9c724a, 0xada18c, 0x180f0f,
]
const shoes = [0x17171a, 0x26292d, 0x523931, 0x2c3136, 0xb2aba0, 0xcdc8b9]
const bags = [0x393535, 0x263441, 0x23272e, 0x604535, 0x815337, 0x323334]

export type Activity = 'walk' | 'queue' | 'talk' | 'look'
function appearance(rng: () => number, activity: Activity = 'walk', variant = Math.floor(rng() * 6)) {
  const pick = (colors: number[]) => colors[Math.floor(rng() * colors.length)]
  const palette = [
    pick(complexions),
    pick(hair),
    pick(jackets),
    pick(trousers),
    pick(shoes),
    pick(bags),
    pick([0xf5f0db, 0xa9c4d3, 0xcf9982, 0x9c5250, 0x262c34, 0x303944, 0xd9d1c4, 0x5e777d]),
    0xeee9d9,
    0x211d20,
  ]
  const colors = new Float32Array(palette.length * 4)
  const color = new T.Color()
  for (const [i, tint] of palette.entries()) color.setHex(tint).toArray(colors, i * 4)
  return {
    colors,
    variant,
    activity,
    phase: rng() * Math.PI * 2,
    scale: 0.907 + rng() * 0.173,
    build: 0.86 + rng() * 0.31,
    step: 0.596 + rng() * 0.153,
    swing: 0.79 + rng() * 0.52,
    x: 0,
    z: 0,
    ground: 0,
    angle: 0,
    dist: 0,
    travel: 0,
    motion: 0,
    opacity: 1,
    priority: 0,
    crossing: '' as '' | 'front' | 'church',
    party: '',
    evening: rng() > 0.54,
  }
}
export type Person = ReturnType<typeof appearance>
export type Track = {
  x: number
  z: number
  dx: number
  dz: number
  span: number
  speed: number
  walkers: Person[]
}

// Offset the outside edge of each surveyed footway. A rectangular block's
// central void, tree trunks, poles and building setbacks all break the route.
function sidewalks(city: City, paving: Paving, obstacles: number[][]) {
  type Block = { left: number; top: number; right: number; bottom: number; ring?: number[] }
  const grid = new Map<number, Block[]>()
  const key = (x: number, z: number) => Math.floor(x / 16) + 4096 * Math.floor(z / 16)
  function insert(block: Block) {
    for (let x = block.left; x < block.right + 16; x += 16)
      for (let z = block.top; z < block.bottom + 16; z += 16) {
        const id = key(x, z)
        const list = grid.get(id)
        if (list) list.push(block)
        else grid.set(id, [block])
      }
  }
  for (const ring of [
    ...city.buildings.map(([_, r]) => r),
    ...cornerObstacles,
    ...eastFootprints,
    ...obstacles,
    flatironPatio.flat(),
    flatironFootprint.flat(),
    worksFootprint,
  ]) {
    const { left, right, top, bottom } = extent(ring)
    insert({ left: left - 0.48, right: right + 0.48, top: top - 0.48, bottom: bottom + 0.48, ring })
  }
  for (const points of [city.trees, paving.poles, frontTrees])
    for (const [x, z] of points)
      insert({ left: x - 0.55, right: x + 0.55, top: z - 0.55, bottom: z + 0.55 })
  function blocked(x: number, z: number, pad = 0.37) {
    const list = grid.get(key(x, z))
    if (list)
      for (const b of list) {
        if (x < b.left || x > b.right || z < b.top || z > b.bottom) continue
        const r = b.ring
        if (!r || inside(r, x, z)) return true
        // A building's bounding rectangle may cover an entire sidewalk.
        // Only run the distance check on segments within shoulder reach.
        for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
          if (
            x < Math.min(r[i], r[j]) - pad ||
            x > Math.max(r[i], r[j]) + pad ||
            z < Math.min(r[i + 1], r[j + 1]) - pad ||
            z > Math.max(r[i + 1], r[j + 1]) + pad
          )
            continue
          if (distanceToSegment(x, z, r[i], r[i + 1], r[j], r[j + 1]) < pad) return true
        }
      }
    return false
  }
  type Edge = { a: number; b: number; c: number; d: number; poly: number[][] }
  const edges: Edge[] = []
  for (const poly of paving.sidewalks) {
    const r = poly[0]
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const a = r[j],
        b = r[j + 1],
        c = r[i],
        d = r[i + 1]
      if (Math.hypot(c - a, d - b) > 10) edges.push({ a, b, c, d, poly })
    }
  }
  const cache = new Map<Edge, Track[]>()
  function paths(edge: Edge) {
    const {
      a,
      b,
      c,
      d,
      poly: [outer, ...holes],
    } = edge
    const len = Math.hypot(c - a, d - b),
      dx = (c - a) / len,
      dz = (d - b) / len
    const rng = random(a * 863 + b * 113 + c * 43 - d * 11)
    const tracks: Track[] = []
    let start = -1
    const clear = (at: number, offset: number) => {
      const x = a + at * dx + offset * dz,
        z = b + at * dz - offset * dx
      return !blocked(x, z, 0.47) && inside(outer, x, z) && !holes.some((r) => inside(r, x, z))
    }
    let offset = 1.39
    const room = (t: number, n: number) => clear(t, n) && clear(t, n - 0.41) && clear(t, n + 0.41)
    for (let t = 0.8; t <= len + 1; t += 0.68) {
      // Margin either side allows shoulders and lateral weight shifts to
      // clear the clipped corners of tree wells on Bremner Boulevard.
      // Walk on the inside of the street furniture on wider sidewalks. This
      // choice is cached with the edge, never rescanned per frame or per eye.
      if (start < 0 && room(t, 2.46)) {
        offset = 2.46
        start = t
        continue
      }
      if (start < 0) offset = 1.39
      if (t < len - 0.65 && room(t, offset)) {
        if (start < 0) start = t
        continue
      }
      if (start < 0) continue
      const span = t - start - 2.6
      if (span >= 7) {
        const count = Math.max(1, Math.round(span / (7.5 + rng() * 5)))
        const walkers = Array.from({ length: count }, () => appearance(rng))
        tracks.push({
          x: a + dx * (start + 0.72) + dz * offset,
          z: b + dz * (start + 0.72) - dx * offset,
          dx,
          dz,
          span,
          speed: 1.08 + rng() * 0.48,
          walkers,
        })
      }
      start = -1
    }
    cache.set(edge, tracks)
    return tracks
  }
  function nearby(x: number, z: number) {
    const result: Track[] = []
    for (const edge of edges) {
      const { a, b, c, d } = edge
      if (distanceToSegment(x, z, a, b, c, d) > 153) continue
      result.push(...(cache.get(edge) ?? paths(edge)))
    }
    return result
  }
  return { nearby, blocked }
}

// Two opposing streams are separated by 80 cm. Rounding the ends of
// the route lets the body turn continuously while the feet keep stepping.
function follow(track: Track, t: number, x: number, z: number, out: Person[]) {
  const { dx, dz, span, speed, walkers } = track
  const radius = 0.4,
    half = span + Math.PI * radius
  const axis = Math.atan2(dx, dz)
  for (const [i, p] of walkers.entries()) {
    const journey = speed * t + (half * 2 * (i + 0.25 + p.phase * 0.071)) / walkers.length
    const along = journey % (2 * half)
    const local = along % half,
      back = along >= half
    const arc = Math.max(0, local - span) / radius
    const end = Math.min(span, local) + radius * Math.sin(arc)
    const a = back ? span - end : end,
      b = (back ? 1 : -1) * Math.cos(arc) * radius
    p.x = track.x + dx * a + dz * b
    p.z = track.z + dz * a - dx * b
    p.dist = (p.x - x) ** 2 + (p.z - z) ** 2
    p.travel = journey / p.scale
    p.motion = 1
    p.angle = axis + arc + (back ? Math.PI : 0)
    if (p.dist > near ** 2 && p.dist < far ** 2) out.push(p)
  }
}

// This 176-second walk visits the Gooderham corner, the pharmacy,
// the Berczy frontage and the Church Street island. Times share the 44 s
// signal clock used by the pedestrian heads and traffic. Each lane has a
// different kerb cut. The two northern legs carry a moving streetcar.
type Waypoint = [time: number, x: number, z: number, ground?: number]
function crossingWalk(returning: boolean) {
  const select = (out: Waypoint, back: Waypoint) => (returning ? back : out)
  const path: Waypoint[] = [
    // Keep outside the temporary scaffold fence and round the light pole.
    [-4, -61.52, 43.92],
    [-1.96, -60.88, 46.16],
    [-0.58, -59.81, 47.65],
    [0.52, -59.92, 48.98],
    [1.25, -60.42, 49.48],
    select([2, -61.35, 50.09], [2, -60.53, 49.62]),
    select([2.24, -61.18, 50.4, -0.12], [2.24, -60.36, 49.93, -0.12]),
    select([11.9, -55.36, 62.44, -0.12], [11.9, -54.54, 61.94, -0.12]),
    select([12.16, -55.17, 62.75], [12.16, -54.4, 62.2]),
    [13.02, -54.22, 63.49],
    [13.85, -53.16, 63.13],
    select([16.36, -49.56, 62.73], [16.36, -49.8, 61.81]),
    select([19.35, -45.18, 63.87], [19.35, -45.15, 62.81]),
    [20.43, -44.26, 64.94],
    select([22.59, -43.96, 68.54], [22.32, -43.96, 66.4]),
    select([23.83, -42.05, 68.47], [23.83, -42.12, 66.43]),
    select([25.15, -40.99, 67.99], [25.15, -41.28, 67.13]),
    select([25.46, -40.55, 67.83, -0.12], [25.46, -40.83, 66.96, -0.12]),
    select([32.05, -31.58, 64.56, -0.12], [32.05, -31.88, 63.67, -0.12]),
    select([32.35, -31.16, 64.41], [32.35, -31.42, 63.51]),
    [33.8, -29.53, 62.71],
    [36.6, -29.22, 58.9],
    [37.35, -29.57, 57.84],
    select([39.4, -31.49, 55.43], [39.4, -30.67, 55.06]),
    [42.32, -31.17, 51.26],
    [44.17, -29.23, 49.41],
    [46.76, -26.45, 46.93],
    [47.94, -24.87, 45.79],
    select([49.1, -24.43, 44.32], [49.1, -23.68, 43.81]),
    select([49.66, -24.9, 43.72], [49.66, -24.19, 43.07]),
    select([49.92, -25.08, 43.44, -0.12], [49.92, -24.38, 42.78, -0.12]),
    select([56.24, -30.16, 35.85, -0.12], [56.24, -29.34, 35.39, -0.12]),
    select([56.52, -30.38, 35.54], [56.52, -29.52, 35.09]),
    [59, -32.15, 32.7],
    [61.6, -35.28, 31.78],
  ]
  const lengths = [0]
  for (let j = 1; j < path.length; j++)
    lengths.push(lengths[j - 1] + Math.hypot(path[j][1] - path[j - 1][1], path[j][2] - path[j - 1][2]))
  const direction = (j: number) => Math.atan2(path[j][1] - path[j - 1][1], path[j][2] - path[j - 1][2])
  const mixAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
  return (p: Person, seconds: number) => {
    let i = 1
    while (i < path.length - 1 && seconds > path[i][0]) i++
    const [t, x, z, h = 0] = path[i - 1],
      [end, a, b, g = 0] = path[i]
    const q = T.MathUtils.clamp((seconds - t) / (end - t), 0, 1)
    p.x = x + (a - x) * q
    p.z = z + (b - z) * q
    p.ground = h + (g - h) * q
    p.crossing = p.ground < 0 ? (seconds > 20 && seconds < 40 ? 'church' : 'front') : ''
    const stride = (lengths[i - 1] + (lengths[i] - lengths[i - 1]) * q) / p.scale
    p.travel = returning ? -stride : stride
    const arrival = seconds - path[0][0],
      departure = path[path.length - 1][0] - seconds
    p.motion = T.MathUtils.smoothstep(Math.min(arrival, departure), 0, 0.54)
    let facing = direction(i)
    if (i > 1 && seconds < t + 0.28)
      facing = mixAngle(direction(i - 1), facing, 0.5 + (0.5 * (seconds - t)) / 0.28)
    if (i < path.length - 1 && seconds > end - 0.28)
      facing = mixAngle(facing, direction(i + 1), 0.5 + (0.5 * (seconds - end)) / 0.28)
    const idle = seconds < 0 ? -0.72 : -1.28
    p.angle = mixAngle(
      idle,
      facing + (returning ? Math.PI : 0),
      T.MathUtils.smoothstep(Math.min(arrival, departure), -1, 0.26),
    )
  }
}

// Standing parties are deliberately off the main walking lines. Each person
// looks towards the others or the door. No identity comes from street photos.
function oldTown(blocked: (x: number, z: number) => boolean) {
  const rng = random(239622)
  const actors: Person[] = []
  function party(
    name: string,
    activity: Activity,
    positions: [number, number][],
    toward?: [number, number],
  ) {
    const X = toward?.[0] ?? positions.reduce((sum, p) => sum + p[0], 0) / positions.length
    const Z = toward?.[1] ?? positions.reduce((sum, p) => sum + p[1], 0) / positions.length
    const first = Math.floor(rng() * 6)
    for (const [i, [x, z]] of positions.entries()) {
      const variant = activity === 'queue' && i === 1 ? 3 : (first + i) % 6
      const p = appearance(rng, activity, variant)
      // Keep the clusters varied even before their accessories are visible.
      new T.Color(jackets[(actors.length * 11 + 8) % jackets.length]).toArray(p.colors, 8)
      p.x = x
      p.z = z
      p.angle = Math.atan2(X - x, Z - z) + (rng() - 0.5) * 0.47
      p.party = name
      p.priority = activity === 'queue' ? 1.3 : 1.18
      if (activity === 'queue') p.evening = false
      if (activity === 'look') p.ground = 0.003
      if (!blocked(x, z)) actors.push(p)
    }
  }
  party('Rexall', 'talk', [
    [-55.62, 65.17],
    [-56.48, 64.76],
    [-56.25, 65.91],
  ])
  party('Rexall', 'talk', [
    [-58.7, 67.35],
    [-59.25, 66.32],
  ])
  party(
    'Rexall',
    'queue',
    [
      [-51.92, 64.55],
      [-50.89, 64.03],
      [-49.98, 63.92],
      [-48.89, 64.19],
    ],
    [-51.08, 65.61],
  )
  party('Rexall', 'talk', [
    [-44.31, 69.39],
    [-43.12, 69.54],
    [-43.93, 70.53],
  ])
  party(
    'Rexall',
    'queue',
    [
      [-42.66, 71.57],
      [-42.24, 72.56],
    ],
    [-42, 66.7],
  )
  party('Gooderham', 'talk', [
    [-59.83, 43.63],
    [-58.82, 43.82],
    [-59.29, 44.59],
  ])
  party('Gooderham', 'talk', [
    [-65.97, 49.73],
    [-66.91, 50.09],
  ])
  party('The Works', 'talk', [
    [-67.45, 22.11],
    [-66.68, 22.9],
    [-67.66, 23.28],
  ])
  party(
    'The Works',
    'queue',
    [
      [-60.49, 15.95],
      [-60.57, 14.91],
    ],
    [-60.04, 21.4],
  )
  party(
    'Mofer',
    'queue',
    [
      [-22.44, 44.01],
      [-21.51, 43.28],
      [-20.91, 42.44],
    ],
    [-20.46, 44.42],
  )
  party('Wildlife', 'talk', [
    [-10.83, 35.39],
    [-10.02, 34.81],
    [-9.58, 35.78],
  ])
  party('Wildlife', 'talk', [
    [-4.56, 32.74],
    [-4.16, 33.5],
  ])
  party('Wellington', 'talk', [
    [-41.61, 10.66],
    [-42.42, 10.14],
    [-41.63, 9.53],
  ])
  party(
    'Wellington',
    'queue',
    [
      [-30.89, 10.73],
      [-31.61, 11.24],
    ],
    [-33.1, 15.7],
  )
  party(
    'Island',
    'look',
    [
      [-34.67, 29.78],
      [-33.46, 29.73],
    ],
    [-66, 44],
  )
  const east = crossingWalk(false),
    west = crossingWalk(true)
  const trips = [0, -1.28, 44, 88, 132, 133.48].map((offset, i) => {
    const p = appearance(rng, 'walk', [2, 1, 4, 0, 3, 5][i])
    p.party = 'Crosswalk'
    p.priority = 2.6
    return { offset, p }
  })
  return (t: number, x: number, z: number, actorsOut: Person[]) => {
    if ((x + 42) ** 2 + (z - 40) ** 2 > 155 ** 2) return
    for (const p of actors) {
      p.dist = (p.x - x) ** 2 + (p.z - z) ** 2
      if (p.dist > near ** 2 && p.dist < far ** 2) actorsOut.push(p)
    }
    for (const { offset, p } of trips) {
      const phase = ((t + 15 + offset) % 176) - 10
      const returning = phase > 75
      const s = returning ? 150 - phase : phase
      ;(returning ? west : east)(p, s)
      p.dist = (p.x - x) ** 2 + (p.z - z) ** 2
      if (p.dist > near ** 2 && p.dist < far ** 2) actorsOut.push(p)
    }
  }
}

export function paths(city: City, paving: Paving, obstacles: number[][] = []) {
  const { nearby, blocked } = sidewalks(city, paving, obstacles),
    visit = visitors(appearance, blocked, follow),
    town = oldTown(blocked)
  const candidates: Person[] = [],
    selected: Person[] = []
  let tracks: Track[] = []
  let lastX = Infinity,
    lastZ = Infinity
  return (t: number, x: number, z: number, sun: number, limit: number) => {
    if (Math.hypot(x - lastX, z - lastZ) > 38) {
      lastX = x
      lastZ = z
      tracks = nearby(x, z)
    }
    candidates.length = selected.length = 0
    town(t, x, z, candidates)
    visit(t, x, z, candidates)
    for (const track of tracks) follow(track, t, x, z, candidates)
    candidates.sort((a, b) => b.priority - a.priority || a.dist - b.dist)
    for (const p of candidates) {
      const d = Math.sqrt(p.dist)
      p.opacity =
        T.MathUtils.smoothstep(d, near, near + 0.63) * (1 - T.MathUtils.smoothstep(d, far - 14, far))
      if (p.activity !== 'walk' && !p.evening) p.opacity *= T.MathUtils.smoothstep(sun, -0.25, 0.07)
      if (p.opacity <= 0 || selected.some((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < 0.65 ** 2)) continue
      selected.push(p)
    }
    selected.sort((a, b) => a.dist / (1 + a.priority * 0.28) - b.dist / (1 + b.priority * 0.28))
    if (selected.length > limit) selected.length = limit
    return selected
  }
}
