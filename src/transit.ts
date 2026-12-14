import { type BufferAttribute, DynamicDrawUsage, Group, type Material, type Mesh } from 'three'
import {
  distanceToSegment,
  extent,
  inside,
  random,
  type City,
  type Paving,
  type Point,
  type Walkable,
} from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'
import { trafficPoses, type TrafficPose } from './traffic.ts'
import type { Route } from './cycling.ts'

const roadY = -0.12
const dark = 0x17181b
const glass = 0x263442
const alloy = 0xadb1b2
const paint = [
  0xb2b5b2, 0x25272b, 0xedece3, 0x626b72, 0x294057, 0x833331, 0x3c4041, 0x171719, 0xafa491, 0xebece6,
]

type Car = { x: number; z: number; angle: number; color: number; wagon: boolean }
type Frame = (u: number, y: number, v: number) => Vec

function frame(x: number, z: number, angle: number): Frame {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return (u, y, v) => [x + c * u - s * v, roadY + y, z + s * u + c * v]
}
function footprint(p: Frame) {
  return [
    [-2.31, 0.94],
    [2.31, 0.94],
    [2.31, -0.94],
    [-2.31, -0.94],
  ].flatMap(([u, v]) => {
    const [x, , z] = p(u, 0, v)
    return [x, z]
  })
}

// Index the surveyed asphalt and rails once. Candidate spaces are offset from
// the actual kerb, then rejected if any corner falls outside the carriageway.
function index(paths: number[][]) {
  const buckets = new Map<number, number[][]>()
  const key = (x: number, z: number) => Math.floor(x / 54) + 1024 * Math.floor(z / 54)
  for (const ring of paths) {
    const { left, right, top, bottom } = extent(ring)
    for (let x = left - 4; x < right + 58; x += 54)
      for (let z = top - 4; z < bottom + 58; z += 54) {
        const k = key(x, z)
        let slot = buckets.get(k)
        if (!slot) {
          slot = []
          buckets.set(k, slot)
        }
        slot.push(ring)
      }
  }
  return (x: number, z: number) => buckets.get(key(x, z)) ?? []
}

function curb(ring: number[], x: number, z: number, dx: number, dz: number, width: number) {
  let best = width * 0.72
  let result: Car | undefined
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const a = ring[j],
      b = ring[j + 1],
      u = ring[i] - a,
      v = ring[i + 1] - b
    const length = Math.hypot(u, v)
    if (length < 1 || Math.abs(u * dx + v * dz) < length * 0.98) continue
    const t = ((x - a) * u + (z - b) * v) / (length * length)
    if (t < 0 || t > 1) continue
    const cx = a + u * t,
      cz = b + v * t
    const d = dx * (cz - z) - dz * (cx - x)
    if (d < 3.95 || d > best) continue
    const angle = Math.atan2(v, u) + (dx * u + dz * v > 0 ? 0 : Math.PI)
    const px = cx + Math.sin(angle) * 1.26,
      pz = cz - Math.cos(angle) * 1.26
    const r = footprint(frame(px, pz, angle))
    if (!r.every((q, k) => k % 2 || inside(ring, q, r[k + 1]))) continue
    best = d
    result = { x: px, z: pz, angle, color: 0, wagon: false }
  }
  return result
}

export function parkedCars(city: City, paving: Paving, walkable?: Walkable, cycling: number[][] = []) {
  const asphalt = index(paving.roads.map((p) => p[0]))
  const rails = index(paving.streetcar)
  const tracks = index(cycling)
  const rng = random(575)
  const spaces: Car[] = []
  function place(x: number, z: number, dx: number, dz: number, width: number) {
    const ring = asphalt(x, z).find((r) => inside(r, x, z))
    if (!ring) return
    const car = curb(ring, x, z, dx, dz, width)
    if (!car) return
    const onTracks = rails(car.x, car.z).some((r) => {
      for (let j = 2; j < r.length; j += 2)
        if (distanceToSegment(car.x, car.z, r[j - 2], r[j - 1], r[j], r[j + 1]) < 2.75) return true
      return false
    })
    if (!onTracks) return car
  }
  for (const [name, kind, width, line] of city.roads) {
    if (!['minor', 'local', 'major'].includes(kind) || width < 8 || width > 20) continue
    if (/^(King St|Bay St|Spadina Ave|University Ave|Lake Shore|Queens Quay|Yonge St)/.test(name)) continue
    for (let i = 2; i < line.length; i += 2) {
      const a = line[i - 2],
        b = line[i - 1],
        u = line[i] - a,
        v = line[i + 1] - b
      const l = Math.hypot(u, v)
      if (l < 42) continue
      const dx = u / l,
        dz = v / l
      for (let t = 15 + rng() * 9; t < l - 14; t += 9 + rng() * 13) {
        const x = a + dx * t,
          z = b + dz * t
        if (rng() > (kind === 'major' ? 0.23 : 0.58)) continue
        const side = rng() > 0.5 ? 1 : -1
        const car = place(x, z, dx * side, dz * side, width)
        if (!car) continue
        car.color = paint[Math.floor(rng() * paint.length)]
        car.wagon = rng() < 0.42
        // The dark SUV parked beside the globe lamp at Roundhouse Park.
        if (Math.hypot(car.x + 974.45, car.z - 751.86) < 0.5) {
          car.color = 0x1a2020
          car.wagon = true
        }
        spaces.push(car)
      }
    }
  }
  // A few additional cars in the bays visible across the Front Street fork.
  for (const [x, z, dx, dz, color] of [
    [-83, 38.3, -0.957, 0.29, 0xedece3],
    [-114, 47.6, -0.957, 0.29, 0x4f555a],
    [-78, 70.7, 0.834, -0.552, 0x304057],
    [-91, 79.5, 0.834, -0.552, 0x9c3229],
  ]) {
    const car = place(x, z, dx, dz, 13.6)
    if (!car || spaces.some((c) => Math.hypot(c.x - car.x, c.z - car.z) < 6)) continue
    car.color = color
    car.wagon = z > 40 && z < 75
    spaces.push(car)
  }
  const clear = spaces.filter(
    ({ x, z }) => !tracks(x, z).some(([a, b, c, d]) => distanceToSegment(x, z, a, b, c, d) < 2),
  )
  if (walkable) for (const car of clear) walkable.add(footprint(frame(car.x, car.z, car.angle)))
  return clear
}

// Face plates have axial normals. Closing a cylinder by tapering its wall
// to zero would keep its radial normals and mirror the sky on the wheel.
export function plate(
  b: Batch,
  p: Frame,
  side: number,
  u: number,
  y: number,
  v: number,
  r: number,
  tint: number,
  finish: number,
  n = 12,
) {
  const pt = (i: number) =>
    p(u + r * Math.cos((i * 2 * Math.PI) / n), y + side * r * Math.sin((i * 2 * Math.PI) / n), side * v)
  for (let i = 0; i < n; i += 2) b.quad(p(u, y, side * v), pt(i), pt(i + 1), pt(i + 2), tint, finish)
}

function wheel(b: Batch, p: Frame, side: number, u: number, rail: boolean, detail: boolean) {
  const r = rail ? 0.301 : 0.338,
    v = rail ? 1.264 : 0.931
  const w = (y: number, z: number) => p(u, y, side * z)
  const segments = detail ? 12 : 8
  // A dark opening beyond the skirt, then tyre, rim, brake and hub.
  if (detail) {
    const cut = (i: number) =>
      p(
        u + side * Math.cos((i * Math.PI) / 8) * (r + 0.057),
        r + Math.sin((i * Math.PI) / 8) * (r + 0.057),
        side * (v - 0.013),
      )
    for (let i = 0; i < 8; i += 2) b.quad(w(r - 0.1, v - 0.013), cut(i), cut(i + 1), cut(i + 2), 0x090a0a)
  }
  b.rod(w(r, v - 0.229), w(r, v), r, r, 0x151618, S.plain, segments)
  plate(b, p, side, u, r, v, r, 0x191a1c, S.plain, segments)
  plate(b, p, side, u, r, v + 0.005, r * 0.692, rail ? 0x666561 : alloy, S.metal, segments)
  if (!detail) return
  plate(b, p, side, u, r, v + 0.009, r * 0.572, 0x302f30, S.plain)
  for (let i = 0; i < 6; i++) {
    const theta = (i * Math.PI) / 3
    const spoke = (angle: number, radius: number) =>
      p(
        u + radius * Math.cos(theta + angle),
        r + radius * side * Math.sin(theta + angle),
        side * (v + 0.013),
      )
    b.quad(
      spoke(-0.43, 0.03),
      spoke(-0.13, r * 0.63),
      spoke(0.136, r * 0.63),
      spoke(0.43, 0.03),
      rail ? 0x777675 : 0xb6babe,
      S.metal,
    )
  }
  plate(b, p, side, u, r, v + 0.017, r * 0.218, rail ? 0x43474a : 0x898b93, S.metal, 8)
}

// Interpolate normals over shared cross sections. The reflections on the
// belt, crown and glazing should turn continuously as the viewer walks by.
function surface(b: Batch, rows: Vec[][], color: number, kind: number, closed = false) {
  const cols = rows[0].length
  const normals = rows.map((row, j) =>
    row.map((_, i): Vec => {
      const l = row[closed ? (i + cols - 1) % cols : Math.max(0, i - 1)]
      const r = row[closed ? (i + 1) % cols : Math.min(i + 1, cols - 1)]
      const a = rows[Math.max(0, j - 1)][i],
        c = rows[Math.min(rows.length - 1, j + 1)][i]
      const dx = r[0] - l[0],
        dy = r[1] - l[1],
        dz = r[2] - l[2]
      const ex = c[0] - a[0],
        ey = c[1] - a[1],
        ez = c[2] - a[2]
      const nx = dy * ez - dz * ey,
        ny = dz * ex - dx * ez,
        nz = dx * ey - dy * ex
      const scale = Math.hypot(nx, ny, nz)
      // The bonnet and trunk collapse to a point at either end.
      if (scale < 1e-8) return [0, 1, 0]
      return [nx / scale, ny / scale, nz / scale]
    }),
  )
  for (let j = 1; j < rows.length; j++)
    for (let i = 0; i < (closed ? cols : cols - 1); i++) {
      const next = (i + 1) % cols
      let n = b.normals.length
      b.quad(rows[j - 1][i], rows[j - 1][next], rows[j][next], rows[j][i], color, kind)
      for (const v of [normals[j - 1][i], normals[j - 1][next], normals[j][next], normals[j][i]]) {
        b.normals[n++] = v[0]
        b.normals[n++] = v[1]
        b.normals[n++] = v[2]
      }
    }
}

// Half outline from the centre of the boot lid around the passenger side
// to the front of the bonnet. Each station gives length, shoulder height
// and distance from the centre line in metres.
const shoulder: Vec[] = [
  [-2.252, 0.948, 0],
  [-2.224, 0.947, 0.414],
  [-2.151, 0.939, 0.689],
  [-2.069, 0.929, 0.795],
  [-1.898, 0.926, 0.853],
  [-1.456, 0.927, 0.884],
  [-0.436, 0.911, 0.882],
  [0.649, 0.883, 0.876],
  [1.383, 0.866, 0.884],
  [1.808, 0.834, 0.864],
  [2.01, 0.793, 0.823],
  [2.133, 0.755, 0.749],
  [2.216, 0.732, 0.617],
  [2.259, 0.718, 0.369],
  [2.274, 0.711, 0],
]
const coarse = [0, 3, 5, 9, 11, 14].map((i) => shoulder[i])
const crease = 0.82
function coachwork(b: Batch, p: Frame, color: number, wagon: boolean, detail: boolean, taxi = false) {
  const half = detail ? shoulder : coarse
  const perimeter = half.concat(
    half
      .slice(1, -1)
      .reverse()
      .map(([u, y, v]): Vec => [u, y, -v]),
  )
  // The lower valance rolls under the bumpers. Keep the belt crease
  // separate so that it catches a narrow stroke of sky above the doors.
  const levels = detail
    ? [
        [0.16, 0.989, 0.934],
        [0.306, 1.019, 1.014],
        [0.512, 1.025, 1.038],
        [crease, 1.014, 1.043],
        [0.845, 1.004, 1.023],
        [1, 1, 1],
      ]
    : [
        [0.171, 1, 0.94],
        [0.5, 1.026, 1.036],
        [1, 1, 1],
      ]
  const rows = levels.map(([h, length, width]) =>
    perimeter.map(([u, y, v]) => p(u * length, h >= crease ? y * h : h, v * width)),
  )
  surface(b, rows, color, S.car, true)
  // Crown the deck and bonnet, narrowing the highlight over the wings.
  const lanes = detail ? [1, 0.74, 0, -0.74, -1] : [1, -1]
  const cap = lanes.map((t) => half.map(([u, y, v]) => p(u, y + (1 - t * t) * 0.047 * v, t * v)))
  if (taxi) {
    const bonnet = half.findIndex(([u]) => u > 1.2)
    surface(
      b,
      cap.map((row) => row.slice(0, bonnet + 1)),
      color,
      S.car,
    )
    surface(
      b,
      cap.map((row) => row.slice(bonnet)),
      0x00989e,
      S.car,
    )
  } else surface(b, cap, color, S.car)
  const rear = wagon ? -1.949 : -1.806
  const back = wagon ? -1.708 : -0.923
  const roof = wagon ? 1.606 : 1.402
  // [longitudinal coordinate, sill height, width, bow at glass centre, crown].
  type Slice = [number, number, number, number, number]
  const sail: Slice = [rear, 0.905, 0.84, -0.112, 0.064]
  const cPost: Slice = [back, roof - 0.071, 0.664, -0.055, 0.052]
  const middle: Slice = [back + 0.266, roof - 0.016, 0.659, 0, 0.049]
  const high: Slice = [-0.302, roof, 0.663, 0, 0.053]
  const aPost: Slice = [0.381, roof - 0.066, 0.652, 0.046, 0.056]
  const screen: Slice = [1.152, 0.865, 0.839, 0.126, 0.049]
  const canopy = (slices: Slice[], tint: number, k: number) => {
    const widths = detail ? [1, 0.82, 0.44, 0, -0.44, -0.82, -1] : [1, -1]
    const rows = widths.map((t) =>
      slices.map(([u, h, v, bow, rise]) => p(u + bow * (1 - t * t), h + rise * (1 - t * t), v * t)),
    )
    surface(b, rows, tint, k)
    if (!detail || k !== S.darkGlass) return
    // Black ceramic frit follows the bowed screen, with the two wipers
    // resting on the lower edge of the windshield.
    const front = slices[0] === aPost
    const at = (j: number, t: number): Vec => {
      const [a, c] = rows[j]
      return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + 0.009, a[2] + (c[2] - a[2]) * t]
    }
    for (let j = 1; j < rows.length; j++) {
      for (const [a, c] of [
        [0, front ? 0.036 : 0.057],
        [front ? 0.91 : 0.956, 1],
      ]) {
        b.quad(at(j - 1, a), at(j - 1, c), at(j, c), at(j, a), 0x11151b)
      }
      if (front && j > 1 && j < 6) {
        const bias = j % 2 === 0 ? -0.016 : 0.016
        b.rod(at(j - 1, 0.857 - bias), at(j, 0.857 + bias), 0.009, 0.009, 0x19191a, S.plain, 4)
      }
    }
  }
  canopy([sail, cPost], 0x16212a, S.darkGlass)
  canopy(detail ? [cPost, middle, high, aPost] : [cPost, aPost], color, S.car)
  canopy([aPost, screen], 0x1b2832, S.darkGlass)
  for (const s of [-1, 1]) {
    const q: Frame = (u, y, v) => p(u, y, v * s)
    const side = (a: Vec, c: Vec, d: Vec, e: Vec, tint: number, k: number = S.car) => {
      if (s > 0) b.quad(q(...a), q(...c), q(...d), q(...e), tint, k)
      else b.quad(q(...c), q(...a), q(...e), q(...d), tint, k)
    }
    const line = (a: Vec, c: Vec, w: number, tint: number, k: number = S.metal) => {
      side(a, c, [c[0], c[1] + w, c[2]], [a[0], a[1] + w, a[2]], tint, k)
    }
    const lo: Vec[] = [
      [rear, 0.905, 0.84],
      [wagon ? -1.559 : -1.367, 0.936, 0.848],
      [-0.356, 0.912, 0.852],
      [-0.244, 0.909, 0.851],
      [1.028, 0.891, 0.846],
      [1.152, 0.865, 0.839],
    ]
    const hi: Vec[] = [
      [back, roof - 0.071, 0.664],
      [back + 0.261, roof - 0.016, 0.659],
      [-0.356, roof - 0.004, 0.663],
      [-0.244, roof - 0.002, 0.663],
      [0.286, roof - 0.051, 0.658],
      [0.381, roof - 0.066, 0.652],
    ]
    for (let j = 1; j < hi.length; j++) {
      const rearWindow = j === 2,
        frontWindow = j === 4
      const window = rearWindow || frontWindow
      const trim = j === 3
      const tint = window ? (rearWindow ? 0x17212a : 0x22303a) : trim ? dark : color
      side(lo[j - 1], lo[j], hi[j], hi[j - 1], tint, window ? S.darkGlass : trim ? S.plain : S.car)
      if (!detail) continue
      const [x0, y0, z0] = lo[j - 1],
        [x1, y1, z1] = lo[j]
      const [u0, h0, v0] = hi[j - 1],
        [u1, h1, v1] = hi[j]
      line([x0, y0 - 0.012, z0 + 0.017], [x1, y1 - 0.012, z1 + 0.017], 0.024, alloy)
      line([u0, h0 - 0.03, v0 + 0.019], [u1, h1 - 0.03, v1 + 0.019], 0.035, color, S.car)
      if (window) {
        line([u0, h0 - 0.052, v0 + 0.029], [u1, h1 - 0.052, v1 + 0.029], 0.021, 0x1b1a1b, S.plain)
        line([x0, y0 + 0.014, z0 + 0.011], [x1, y1 + 0.014, z1 + 0.011], 0.026, dark, S.plain)
      }
    }
    if (!detail) continue
    // Canted quarter lights and door gaps follow the waist rather than
    // floating in front of the sheet metal.
    side(
      [-0.979, 0.939, 0.854],
      [-0.951, 0.939, 0.854],
      [wagon ? -1.005 : -0.66, roof - 0.06, 0.706],
      [wagon ? -1.033 : -0.688, roof - 0.06, 0.706],
      dark,
      S.plain,
    )
    for (const x of [-1.256, -0.305, 0.913]) {
      const head = x < -0.5 ? 0.932 : x < 0 ? 0.911 : 0.89
      const seam: Vec[] = [
        [x + 0.015, 0.206, 0.873],
        [x, 0.326, 0.9],
        [x - 0.031, 0.553, 0.925],
        [x - 0.03, 0.733, 0.928],
        [x, head, 0.89],
      ]
      for (let j = 1; j < seam.length; j++) {
        const [u, h, v] = seam[j - 1],
          [t, y, d] = seam[j]
        side([u - 0.009, h, v], [u + 0.002, h, v], [t + 0.002, y, d], [t - 0.009, y, d], 0x353537, S.plain)
      }
    }
    for (const u of [-1.107, -0.127]) {
      const y = u > -0.3 ? 0.792 : 0.812
      line([u - 0.073, y - 0.02, 0.924], [u + 0.11, y - 0.02, 0.925], 0.036, 0x29272a, S.plain)
      line([u - 0.086, y - 0.005, 0.931], [u + 0.113, y - 0.005, 0.932], 0.029, alloy)
    }
    line([-1.058, 0.198, 0.855], [1.076, 0.198, 0.855], 0.053, dark, S.plain)
    line([-1.034, 0.249, 0.877], [1.046, 0.249, 0.877], 0.014, 0x747576)
    // An inset rear-facing mirror, short arm and rounded colour-matched cap.
    b.rod(q(0.871, 0.922, 0.832), q(0.799, 0.982, 1.003), 0.034, 0.027, dark, S.plain, 5)
    const mirror = [
      [-0.085, 0.019],
      [-0.06, 0.071],
      [0.052, 0.059],
      [0.094, 0.017],
      [0.045, -0.045],
      [-0.061, -0.042],
    ]
    const edge = mirror.map(([v, h]) => q(0.753, 0.998 + h, 0.993 + s * v))
    const bevel = mirror.map(([v, h]) => q(0.809, 0.998 + 0.928 * h, 0.993 + s * v))
    const tip = mirror.map(([v, h]) => q(0.875, 1.004 + 0.44 * h, 0.993 + s * 0.41 * v))
    surface(b, [edge, bevel, tip], color, S.car, true)
    for (let i = 0; i < 6; i += 2) {
      b.quad(q(0.746, 0.998, 0.993), edge[i], edge[i + 1], edge[(i + 2) % 6], 0x6a797f, S.darkGlass)
      b.quad(q(0.888, 1, 0.993), tip[(i + 2) % 6], tip[i + 1], tip[i], color, S.car)
    }
  }
}
// Radiused wheel openings cover the sill behind each tyre. A different
// finish on the brake disc, machined lip and spokes separates their depth.
type Wheel = { first: number; u: number; points: number[]; normals: number[] }
function roadWheel(
  b: Batch,
  p: Frame,
  side: number,
  u: number,
  wagon: boolean,
  detail: boolean,
  wheels?: Wheel[],
) {
  const r = wagon ? 0.349 : 0.337
  const face = (v: number, radius: number, tint: number, k: number, n: number) =>
    plate(b, p, side, u, r, v, radius, tint, k, n)
  if (!detail) {
    face(0.941, r, 0x161719, S.plain, 6)
    face(0.949, r * 0.61, 0x7e8183, S.metal, 6)
    return
  }
  const pt = (t: number, radius: number, v: number) =>
    p(u + Math.cos(t) * radius, r + Math.sin(t) * radius, side * v)
  const arc = (t: number, radius: number, v: number) => pt(side > 0 ? t : Math.PI - t, radius, v)
  const well = r + 0.045
  for (let i = 0; i < 10; i++) {
    const a = ((i / 10) * 1.21 - 0.105) * Math.PI,
      c = (((i + 1) / 10) * 1.21 - 0.105) * Math.PI
    const cut = arc(a, well, 0.935),
      next = arc(c, well, 0.935)
    if (i % 2 === 0) b.quad(p(u, r - 0.116, side * 0.935), cut, next, arc(2 * c - a, well, 0.935), 0x090a0a)
    b.quad(
      cut,
      arc(a, well + 0.033, 0.922),
      arc(c, well + 0.033, 0.922),
      next,
      wagon ? 0x39393a : 0x666360,
      S.metal,
    )
  }
  b.rod(p(u, r, side * 0.704), p(u, r, side * 0.933), r, r, 0x151617, S.plain, 16)
  face(0.944, r, 0x18191b, S.plain, 16)
  face(0.951, r * 0.692, 0xa6a7a7, S.metal, 16)
  face(0.957, r * 0.62, 0x292b2c, S.plain, 12)
  face(0.959, r * 0.443, 0x515052, S.metal, 10)
  const spokes = wagon ? 6 : 5
  const first = b.coords.length
  for (let i = 0; i < spokes; i++) {
    const t = i * ((2 * Math.PI) / spokes)
    for (const s of [-1, 1]) {
      const x = t + s * 0.174
      b.quad(
        arc(t - 0.275, 0.047, 0.977),
        arc(x - 0.076, 0.217, 0.963),
        arc(x + 0.076, 0.217, 0.963),
        arc(t + 0.275, 0.047, 0.977),
        s === 1 ? 0xbcc3c6 : 0x8e9498,
        S.metal,
      )
    }
  }
  wheels?.push({ first, u, points: b.coords.slice(first), normals: b.normals.slice(first) })
  face(0.983, 0.058, 0x7a7b7c, S.metal, 8)
  face(0.987, 0.032, 0x23262b, S.plain, 6)
}

// Layer the front intake and rear lamp assemblies over the curved bumper.
// Local width runs to the viewer's left on the nose and right on the boot.
function fascias(b: Batch, p: Frame, detail: boolean, serial: number, live = false) {
  for (const end of [-1, 1]) {
    const front = end === 1
    const profile = front ? shoulder.slice(-6).reverse() : shoulder.slice(0, 6)
    // Trace the actual contour at each side of a lamp. A flat rear decal
    // would intersect the rolled corners halfway around the bumper.
    const face = (v: number, y: number, d: number) => {
      const radius = Math.abs(v)
      let i = 1
      while (i < profile.length - 1 && profile[i][2] < radius) i++
      const [a, ha, va] = profile[i - 1],
        [c, hc, vc] = profile[i]
      const f = (radius - va) / (vc - va)
      const base = a + (c - a) * f
      const peak = ha + (hc - ha) * f
      const t = Math.min(1, Math.max(0, (y - 0.512) / (peak * crease - 0.512)))
      const high = Math.min(1, Math.max(0, (y - peak * crease) / (peak * (1 - crease))))
      const scale =
        y < 0.306
          ? 0.989 + (y - 0.16) * 0.205
          : y < 0.512
            ? 1.019 + (y - 0.306) * 0.029
            : 1.025 - 0.011 * t - 0.014 * high
      const turn = Math.max(0, radius - 0.72) * 2.94
      const width = y < 0.512 ? 1.018 : 1.038 + 0.005 * t - 0.043 * high
      return p(base * scale + end * d, y, -end * (v * width + Math.sign(v) * turn * d))
    }
    const panel = (
      left: number,
      right: number,
      y: number,
      h: number,
      depth: number,
      tone: number,
      k: number = S.plain,
    ) => {
      const band = (l: number, r: number) =>
        b.quad(face(l, y, depth), face(r, y, depth), face(r, y + h, depth), face(l, y + h, depth), tone, k)
      if (detail && right - left > 0.47) {
        band(left, 0)
        band(0, right)
      } else band(left, right)
    }
    if (front) {
      panel(-0.515, 0.515, 0.319, 0.223, 0.034, 0x121517)
      if (detail) {
        panel(-0.49, 0.49, 0.24, 0.071, 0.022, 0x151519)
        for (let j = 0; j < 4; j++) panel(-0.49, 0.49, 0.341 + 0.043 * j, 0.009, 0.042, 0x7b8083, S.metal)
        panel(-0.426, 0.426, 0.572, 0.084, 0.016, 0x0d1014)
        panel(-0.413, 0.413, 0.637, 0.019, 0.024, alloy, S.metal)
      }
    } else if (detail) {
      panel(-0.284, 0.284, 0.421, 0.209, 0.021, 0x39383a)
      panel(-0.326, 0.326, 0.621, 0.024, 0.027, alloy, S.metal)
      panel(-0.475, 0.475, 0.188, 0.096, 0.016, 0x222223)
      panel(-0.153, 0.153, 0.876, 0.019, 0.021, 0x8c1119, live ? S.signal : S.car)
      panel(-0.051, 0.051, 0.736, 0.051, 0.023, alloy, S.metal)
    }
    for (const side of [-1, 1]) {
      const band = (
        l: number,
        r: number,
        y: number,
        h: number,
        d: number,
        tone: number,
        k: number = S.plain,
      ) => panel(side > 0 ? l : -r, side > 0 ? r : -l, y, h, d, tone, k)
      const h = front ? 0.572 : 0.683
      const outerH = front ? 0.635 : 0.719
      const lower = front ? 0.374 : 0.313
      const lens = front ? 0xbac7cf : 0xa41318
      const led = front ? 0xf0f4ed : 0xf33329
      const mid = profile[2][2]
      const corner = profile[3][2]
      const tip = profile[4][2] - 0.012
      const sections = detail
        ? [
            [lower, mid, h, h + 0.011],
            [mid, corner, h + 0.011, outerH - 0.023],
            [corner, tip, outerH - 0.023, outerH],
          ]
        : [
            [lower, mid, h, h + 0.011],
            [mid, corner, h + 0.011, outerH],
          ]
      for (const [a, c, y0, y1] of sections) {
        const strip = (y: number, height: number, d: number, tint: number, k: number) => {
          const depth = c === tip ? d * 0.44 : d
          const u = face(a * side, y0 + y, d),
            v = face(c * side, y1 + y, depth)
          const g = face(c * side, y1 + y + height, depth),
            f = face(a * side, y0 + y + height, d)
          if (side > 0) b.quad(u, v, g, f, tint, k)
          else b.quad(v, u, f, g, tint, k)
        }
        strip(0, 0.126, 0.022, lens, live && !detail ? S.signal : front ? S.metal : S.car)
        if (detail) {
          strip(0.024, 0.067, 0.031, front ? 0x434b51 : 0x6f0d18, front ? S.darkGlass : S.car)
          strip(0.011, 0.018, 0.037, led, live ? S.signal : S.metal)
          strip(0.089, 0.014, 0.037, led, live ? S.signal : S.metal)
        }
      }
      if (!detail) continue
      if (front) {
        band(0.444, 0.527, 0.605, 0.049, 0.044, 0xc8d5de, live ? S.signal : S.metal)
        band(0.572, 0.621, 0.607, 0.048, 0.044, 0xe8e6d3, live ? S.signal : S.metal)
        band(0.713, 0.742, 0.626, 0.053, 0.042, 0xed8522, S.car)
        band(0.56, 0.752, 0.295, 0.16, 0.031, 0x16191b)
        band(0.613, 0.726, 0.338, 0.043, 0.048, 0x99a6a9, S.metal)
        band(0.543, 0.775, 0.263, 0.033, 0.048, 0x242426)
      } else {
        band(0.326, 0.476, 0.728, 0.035, 0.047, 0xc4bab0, S.metal)
        band(0.499, 0.724, 0.339, 0.033, 0.035, 0xa30f15, S.car)
        band(0.485, 0.654, 0.216, 0.051, 0.037, alloy, S.metal)
        band(0.495, 0.646, 0.225, 0.032, 0.048, 0x0e1111)
        band(0.312, 0.477, 0.816, 0.014, 0.025, alloy, S.metal)
      }
    }
    if (detail) {
      const h = front ? 0.436 : 0.513
      panel(-0.168, 0.168, h - 0.086, 0.171, 0.047, 0x1a1a1c)
      panel(-0.155, 0.155, h - 0.074, 0.148, 0.053, 0xe2e4e2)
      panel(-0.108, 0.108, h + 0.042, 0.012, 0.058, 0x425779)
      // Stylized blue-on-white plates use the same seeded markings at
      // both ends. Four strokes per symbol give a fixed geometry cost.
      const strokes = [
        [0, 0, 6, 61],
        [21, 0, 6, 61],
        [0, 55, 27, 6],
        [0, 28, 27, 6],
        [0, 0, 27, 6],
        [21, 28, 6, 33],
        [21, 0, 6, 33],
        [0, 28, 6, 33],
        [0, 0, 6, 33],
      ]
      const letters = [
        [0, 2, 3, 4],
        [0, 2, 3, 5],
        [0, 1, 2, 3],
        [1, 2, 4, 8],
        [7, 8, 2, 4],
      ]
      const digits = [
        [1, 2, 3, 4],
        [1, 0, 2, 4],
        [1, 7, 3, 2],
        [7, 3, 6, 4],
        [1, 3, 4, 7],
      ]
      let sequence = serial
      for (let j = 0; j < 7; j++) {
        const u = -0.123 + 0.036 * j + (j >= 4 ? 0.011 : 0)
        const alphabet = j < 4 ? letters : digits
        for (const k of alphabet[sequence % alphabet.length]) {
          const [x, y, w, l] = strokes[k]
          panel(u + x * 0.001, u + (x + w) * 0.001, h - 0.034 + y * 0.001, l * 0.001, 0.061, 0x153452)
        }
        sequence = Math.floor(sequence / alphabet.length)
      }
    }
  }
}
// Use the same world UVs as the road so the shaded area retains asphalt
// grain. Fade to the original albedo beyond the tyres, without an alpha pass.
export function contactShadow(b: Batch, p: Frame, detail: boolean, concrete = false) {
  const lo = p(-2.096, 0.021, 0.813),
    hi = p(2.096, 0.021, 0.813)
  const inner = [lo, hi, p(2.096, 0.021, -0.813), p(-2.096, 0.021, -0.813)]
  const outer = [
    p(-2.412, 0.021, 1.122),
    p(2.412, 0.021, 1.122),
    p(2.412, 0.021, -1.122),
    p(-2.412, 0.021, -1.122),
  ]
  const start = b.coords.length
  const k = concrete ? S.concrete : S.asphalt
  const scale = concrete ? 4.05 : 5.4
  b.quad(inner[0], inner[1], inner[2], inner[3], 0x4a4642, k)
  if (detail) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      b.quad(outer[i], outer[j], inner[j], inner[i], 0x4a4642, k)
      b.colors.fill(concrete ? 0.61 : 1, b.colors.length - 12, b.colors.length - 6)
    }
  }
  for (let i = start; i < b.coords.length; i += 3) {
    b.tiles[i] = b.coords[i] / scale
    b.tiles[i + 1] = -b.coords[i + 2] / scale
  }
}

export function motorcar(
  b: Batch,
  { x, z, angle, color, wagon }: Car,
  detail: boolean,
  motion?: { wheels: Wheel[]; taxi: boolean; serial: number },
) {
  const p = frame(x, z, angle)
  coachwork(b, p, color, wagon, detail, motion?.taxi)
  for (const s of [-1, 1])
    for (const u of [-1.42, 1.429]) roadWheel(b, p, s, u, wagon, detail, motion?.wheels)
  fascias(b, p, detail, motion?.serial ?? Math.abs(Math.round(x * 4867 + z * 983)), !!motion)
  // A moving car crosses the TTC rail and flange strips at -0.092/-0.099.
  // Lift the contact patch just clear of them to prevent coincident faces.
  const shadow: Frame = motion ? (u, y, v) => p(u, y + 0.012, v) : p
  contactShadow(b, shadow, detail || !!motion)
}

// The orange Beck cars around St. Lawrence have a turquoise bonnet,
// a small white roof sign with an amber cap and winged white door marks.
function taxiDetails(b: Batch, detail: boolean) {
  if (!detail) {
    // Keep the entire fleet below 7k triangles even if every car is a cab.
    for (const s of [-1, 1]) {
      b.wall(-0.4, 0.14 * s, -0.19, 0.14 * s, roadY + 1.32, roadY + 1.488, 0xe5ac45, S.signal)
      b.wall(
        -0.296 + 0.104 * s,
        -0.14,
        -0.296 + 0.104 * s,
        0.14,
        roadY + 1.32,
        roadY + 1.488,
        0xe5ac45,
        S.signal,
      )
    }
    return
  }
  b.box(-0.296, roadY + 1.483, 0, 0.22, 0.135, 0.324, 0xe9efe9, S.car)
  b.box(-0.296, roadY + 1.57, 0, 0.13, 0.058, 0.196, 0xee940b, S.signal)
  b.box(-0.296, roadY + 1.455, 0, 0.241, 0.024, 0.355, 0x23282a)
  const marks = [
    // Three tapering wings, followed by B, e, c, k.
    [0, 13, 14, 13],
    [2, 9, 14, 9],
    [6, 5, 14, 5],
    [15, 2, 15, 14],
    [15, 14, 21, 14],
    [21, 14, 23, 12],
    [23, 12, 23, 10],
    [23, 10, 21, 8],
    [15, 8, 21, 8],
    [21, 8, 24, 6],
    [24, 6, 24, 4],
    [24, 4, 22, 2],
    [15, 2, 22, 2],
    [35, 2, 29, 2],
    [29, 2, 27, 4],
    [27, 4, 27, 8],
    [27, 8, 29, 10],
    [29, 10, 33, 10],
    [33, 10, 35, 8],
    [35, 8, 35, 6],
    [35, 6, 27, 6],
    [45, 2, 40, 2],
    [40, 2, 38, 4],
    [38, 4, 38, 8],
    [38, 8, 40, 10],
    [40, 10, 45, 10],
    [48, 2, 48, 14],
    [48, 6, 55, 11],
    [50, 7, 55, 2],
  ]
  for (const s of [-1, 1]) {
    const at = (u: number, v: number): Vec => [
      s * (u - 27.5) * 0.012 - 0.777,
      roadY + 0.53 + v * 0.012,
      s * 0.929,
    ]
    for (const [u, v, x, y] of marks) {
      const l = Math.hypot(x - u, y - v)
      const dx = (x - u) / l,
        dy = (y - v) / l
      b.quad(
        at(u - dx + dy, v - dy - dx),
        at(x + dx + dy, y + dy - dx),
        at(x + dx - dy, y + dy + dx),
        at(u - dx - dy, v - dy + dx),
        0xfaf6ec,
      )
    }
  }
}

// Retain the same reflective body and window profiles as the parked
// models. Only the hub spokes, live lamps and road UVs change per frame.
function movingModel(material: Material, style: number, detail: boolean) {
  const taxi = style === 0,
    wagon = style === 2 || style === 4 || style === 7 || style === 9
  const wheels: Wheel[] = []
  const b = new Batch()
  const color = taxi ? 0xe96312 : paint[style - 1]
  motorcar(b, { x: 0, z: 0, angle: 0, color, wagon }, detail, { wheels, taxi, serial: 3148 + 1727 * style })
  if (taxi) taxiDetails(b, detail)
  const mesh = b.mesh(material)
  mesh.name = taxi ? 'Beck taxi' : wagon ? 'Crossover' : 'Sedan'
  const attribute = (key: string) => mesh.geometry.getAttribute(key) as BufferAttribute
  const pos = attribute('position')
  const normal = attribute('normal')
  const tile = attribute('tile')
  const ink = attribute('color')
  const rear: number[] = []
  let contact = 0
  for (let i = 0; i < pos.count; i++) {
    if (tile.getZ(i) === S.signal && pos.getX(i) < -1.8) rear.push(i)
    if (tile.getZ(i) === S.asphalt && !contact) contact = i
  }
  for (const attr of [pos, normal, tile, ink]) attr.setUsage(DynamicDrawUsage)
  let past = Infinity,
    brakes: boolean | undefined
  const radius = wagon ? 0.349 : 0.337
  function update(car: TrafficPose) {
    if (brakes !== car.braking) {
      brakes = car.braking
      for (const i of rear)
        ink.setXYZ(i, brakes ? 0.93 : 0.194, brakes ? 0.014 : 0.005, brakes ? 0.006 : 0.003)
      ink.needsUpdate = true
    }
    if (past === car.travel && mesh.position.x === car.x && mesh.position.z === car.z) return
    past = car.travel
    const scale = (1 + car.scale) * 0.5
    mesh.scale.set(scale, scale, car.scale)
    mesh.position.set(car.x, roadY * (1 - scale), car.z)
    mesh.rotation.y = -car.angle
    const c = Math.cos(car.angle),
      s = Math.sin(car.angle)
    // The contact quad samples asphalt in world space so the road grain
    // stays still while a vehicle rolls over it.
    for (let i = contact; i < contact + 20; i++) {
      const u = pos.getX(i) * scale,
        v = pos.getZ(i) * car.scale
      tile.setXY(i, (car.x + c * u - s * v) / 5.4, -(car.z + s * u + c * v) / 5.4)
    }
    tile.clearUpdateRanges()
    tile.addUpdateRange(contact * 3, 60)
    tile.needsUpdate = true
    if (!detail) return
    const cos = Math.cos(car.travel / (scale * radius)),
      sin = Math.sin(car.travel / (scale * radius))
    pos.clearUpdateRanges()
    normal.clearUpdateRanges()
    for (const { first, u, points, normals } of wheels) {
      for (let i = 0; i < points.length; i += 3) {
        const x = points[i] - u,
          y = points[i + 1] - roadY - radius
        const nx = normals[i],
          ny = normals[i + 1]
        pos.setXY((i + first) / 3, u + cos * x + sin * y, roadY + radius + cos * y - sin * x)
        normal.setXY((i + first) / 3, cos * nx + sin * ny, cos * ny - sin * nx)
      }
      pos.addUpdateRange(first, points.length)
      normal.addUpdateRange(first, normals.length)
    }
    pos.needsUpdate = true
    normal.needsUpdate = true
  }
  return { mesh, detail, update }
}

// Keep the nearest three complete. The rest use the low-poly shell,
// with live lights and a soft contact shadow retained at both levels.
function movingVehicles(material: Material) {
  const group = new Group()
  group.name = 'Moving traffic'
  const models = new Map<number, ReturnType<typeof movingModel>>()
  function update(t: number, x: number, z: number) {
    const distance = (p: TrafficPose) => (p.x - x) ** 2 + (p.z - z) ** 2
    const active = trafficPoses(t, x, z)
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, 12)
    const near = (i: number) => i < 3 && distance(active[i]) < 64 ** 2
    for (const [id, model] of models) {
      const i = active.findIndex((p) => p.id === id)
      if (i !== -1 && near(i) === model.detail) continue
      group.remove(model.mesh)
      model.mesh.geometry.dispose()
      models.delete(id)
    }
    for (let i = 0; i < active.length; i++) {
      const p = active[i]
      let model = models.get(p.id)
      if (!model) {
        model = movingModel(material, p.style, near(i))
        group.add(model.mesh)
        models.set(p.id, model)
      }
      model.update(p)
    }
    return active
  }
  return { group, update }
}

// Reserve one complete low-detail shell for every visible vehicle before
// upgrading the nearest cars. Count both styles to keep the bound valid
// when the seeded distribution changes between blocks.
function carCost(detail: boolean) {
  return Math.max(
    ...[false, true].map((wagon) => {
      const b = new Batch()
      motorcar(b, { x: 0, z: 0, angle: 0, color: 0, wagon }, detail)
      return b.triangles.length
    }),
  )
}

const red = 0xc9202c,
  white = 0xe4e2db,
  rubber = 0x35383a
const lengths = [6.55, 5.54, 5.68, 5.54, 6.55]
const local: Frame = (u, y, v) => [u, y, v]
const safety = 0xf4bf31

// TTC's red winged shield, built out of the same batch as the skirt.
function badge(b: Batch, side: number) {
  const p = (u: number, y: number, v = 1.263): Vec => [u * side, y, side * v]
  const bar = (u: number, y: number, w: number, h: number, v: number, tint: number) => {
    b.quad(
      p(u - w / 2, y - h / 2, v),
      p(u + w / 2, y - h / 2, v),
      p(u + w / 2, y + h / 2, v),
      p(u - w / 2, y + h / 2, v),
      tint,
      S.paint,
    )
  }
  for (let i = 0; i < 3; i++) bar(0, 0.912 - i * 0.038, 0.71 - i * 0.102, 0.027, 1.255, red)
  b.quad(p(-0.131, 0.692), p(0.131, 0.692), p(0.189, 0.947), p(-0.189, 0.947), red, S.paint)
  b.quad(
    p(-0.112, 0.704, 1.268),
    p(0.112, 0.704, 1.268),
    p(0.149, 0.914, 1.268),
    p(-0.149, 0.914, 1.268),
    white,
    S.paint,
  )
  b.quad(
    p(-0.099, 0.717, 1.271),
    p(0.099, 0.717, 1.271),
    p(0.136, 0.902, 1.271),
    p(-0.136, 0.902, 1.271),
    red,
    S.paint,
  )
  for (const u of [-0.074, 0]) {
    bar(u, 0.861, 0.063, 0.021, 1.276, 0xfff5df)
    bar(u, 0.811, 0.022, 0.096, 1.276, 0xfff5df)
  }
  for (const y of [0.776, 0.861]) bar(0.075, y, 0.056, 0.019, 1.276, 0xfff5df)
  bar(0.05, 0.818, 0.019, 0.083, 1.276, 0xfff5df)
}

function destination(b: Batch, x: number) {
  // Individual lit segments on the 503 destination board.
  const rows = [
    '111 111 111   101 111 110 101',
    '100 101 001   101 101 101 110',
    '111 101 111   010 101 110 100',
    '001 101 001   010 101 101 110',
    '111 111 111   010 111 101 101',
  ]
  for (const [i, row] of rows.entries()) {
    for (let j = 0; j < row.length; j++)
      if (row[j] === '1') {
        const v = (row.length / 2 - j) * 0.047,
          y = 2.728 - i * 0.047
        b.quad(
          [x, y, v],
          [x, y, v - 0.039],
          [x, y + 0.039, v - 0.039],
          [x, y + 0.039, v],
          0xffae35,
          S.signal,
        )
      }
  }
}

function tramSection(i: number, material: Material) {
  const b = new Batch(),
    half = lengths[i] / 2
  const lo = -half + (i === 4 ? 0.69 : 0.23),
    hi = half - (i === 0 ? 0.81 : 0.23)
  const width = hi - lo,
    c = (hi + lo) / 2
  const body = (y: number, h: number, d: number, color: number, surface: number = S.car) => {
    b.box(c, y, 0, width, h, d, color, surface)
  }
  body(0.37, 0.35, 2.4, red)
  body(0.82, 0.56, 2.49, white)
  body(1.87, 1.55, 2.501, 0x191e22, S.darkGlass)
  body(2.74, 0.22, 2.504, red)
  body(3.0, 0.32, 2.247, white)
  body(3.216, 0.169, 1.68, 0x7c8081, S.metal)
  b.box(c, 3.37, 0, 3.26, 0.21, 1.62, 0x6e7271, S.metal)
  for (const side of [-1, 1]) {
    const s = side * 1.26
    // Thin decals and gaskets only need one outward-facing quad each.
    const strip = (
      u: number,
      y: number,
      w: number,
      h: number,
      v: number,
      tint: number,
      k: number = S.plain,
    ) => {
      b.wall(u - (side * w) / 2, v * side, u + (side * w) / 2, v * side, y - h / 2, y + h / 2, tint, k)
    }
    const rail = (y: number, d: number, h: number, e: number, tint: number) => {
      const x = side > 0 ? lo : hi,
        z = side > 0 ? hi : lo
      b.quad([x, y, side * d], [z, y, side * d], [z, h, side * e], [x, h, side * e], tint, S.car)
    }
    rail(0.196, 1.201, 0.291, 1.244, 0xa01624)
    rail(0.291, 1.244, 0.549, 1.252, red)
    rail(2.795, 1.26, 2.873, 1.222, red)
    rail(2.873, 1.222, 3.042, 1.21, white)
    rail(3.042, 1.21, 3.17, 1.13, 0xc3c4ba)
    strip(c, 0.304, width, 0.015, 1.249, 0xe3444a)
    strip(c, 2.592, width, 0.019, 1.261, 0x888f94, S.metal)
    strip(c, 1.164, width, 0.024, 1.256, 0x555654)
    for (let j = 0; j < 4; j++) {
      const a = lo + (j * width) / 4
      const middle = a + width / 8,
        bay = width / 4
      const door =
        side === 1 && ((i === 0 && j === 3) || (i === 4 && j === 0) || ((i === 1 || i === 3) && j === 1))
      if (door) {
        b.box(a + width / 8, 1.48, s, width / 4 - 0.04, 2.38, 0.055, dark)
        strip(middle, 0.306, bay - 0.043, 0.034, 1.31, alloy, S.metal)
        strip(middle, 0.341, bay - 0.054, 0.027, 1.31, safety, S.paint)
        strip(middle, 2.642, bay - 0.075, 0.029, 1.303, 0x8d8e86, S.metal)
        for (const d of [1, 3]) {
          const center = a + (d * width) / 16,
            sign = d - 2
          const span = width / 8 - 0.115,
            pole = center + sign * span * 0.235
          strip(center, 1.62, span, 1.91, 1.303, glass, S.darkGlass)
          strip(center, 0.5, span + 0.016, 0.21, 1.304, red, S.car)
          strip(center, 1.024, span, 0.047, 1.308, 0x69757a, S.metal)
          strip(center, 2.49, span - 0.046, 0.02, 1.31, 0xb5c0bd, S.metal)
          strip(pole, 1.642, 0.039, 1.795, 1.311, 0x9a7727, S.darkGlass)
          strip(pole - 0.012, 1.644, 0.01, 1.792, 1.313, safety, S.metal)
          strip(middle + sign * 0.032, 1.498, 0.024, 2.22, 1.298, 0x565550)
          const push = middle + sign * 0.108
          plate(b, local, side, push, 1.21, 1.315, 0.084, 0x101716, S.plain)
          plate(b, local, side, push, 1.21, 1.319, 0.065, safety, S.paint)
          plate(b, local, side, push, 1.21, 1.322, 0.041, dark, S.plain, 8)
          strip(push, 1.209, 0.031, 0.011, 1.325, 0xe1f1de)
          // Door-edge reflectors and dark lower grip.
          strip(center, 0.487, 0.193, 0.023, 1.311, 0xe4d6c1, S.paint)
          strip(center, 1.855, 0.144, 0.109, 1.319, 0xe7e2ca, S.paint)
          strip(center, 1.866, 0.109, 0.022, 1.323, red)
          strip(center, 1.829, 0.09, 0.013, 1.323, dark)
        }
      } else {
        b.box(a + width / 8, 1.927, s, width / 4 - 0.092, 1.265, 0.034, glass, S.darkGlass)
        strip(middle, 2.244, bay - 0.08, 0.039, 1.291, dark)
        strip(middle, 2.274, bay - 0.1, 0.012, 1.292, 0x969d9d, S.metal)
        strip(middle, 2.49, bay - 0.22, 0.018, 1.29, 0xc3c7bf, S.metal)
        strip(middle, 1.308, bay - 0.086, 0.021, 1.29, 0x757f83, S.metal)
        strip(middle, 1.394, bay - 0.099, 0.125, 1.28, 0x19252a, S.darkGlass)
        for (const sign of [-1, 1]) {
          const seat = middle + sign * bay * 0.197
          strip(seat, 1.455, bay * 0.313, 0.208, 1.282, 0x273442, S.darkGlass)
          strip(seat, 1.55, bay * 0.312, 0.015, 1.284, 0x4e5f63, S.metal)
        }
        const pole = middle + (j % 2 === 0 ? 1 : -1) * bay * 0.302
        strip(pole, 1.772, 0.031, 0.891, 1.285, 0xa1813a, S.darkGlass)
        strip(pole - 0.011, 1.772, 0.008, 0.891, 1.288, 0xc49e53, S.metal)
        strip(middle, 1.92, bay - 0.1, 0.018, 1.289, 0x7b817b, S.darkGlass)
        strip(a + 0.012, 1.93, 0.014, 1.268, 1.272, 0x5b6265, S.metal)
      }
    }
    strip(c, 1.071, width, 0.067, 1.27, red, S.car)
    for (const u of [lo + 0.1, hi - 0.1]) {
      strip(u, 0.521, 0.105, 0.061, 1.267, rubber)
      strip(u, 0.52, 0.083, 0.039, 1.271, 0xfb8e16, S.signal)
    }
    if (i % 2 === 0) {
      for (const u of [-0.93, 0.93]) wheel(b, local, side, u, true, true)
      badge(b, side)
      for (let j = 0; j < 7; j++) strip(lo + 0.548, 0.574 + j * 0.053, 0.61, 0.021, 1.277, 0x434648)
    }
  }
  if (i < 4) {
    // Overlapping recessed bellows keep the five sections joined through
    // the tight street curves, even on the outside of the bend.
    b.box(-half, 1.57, 0, 0.68, 2.62, 2.03, rubber)
    for (let j = 0; j < 5; j++) b.box(-half - 0.205 + j * 0.102, 1.57, 0, 0.056, 2.66, 2.214, 0x4e5053)
  }
  if (i === 0 || i === 4) {
    const sign = i === 0 ? 1 : -1
    const nose = half
    // Rotate the rear end by 180 degrees so the winding stays outward.
    const p: Frame = (u, y, v) => [u * sign, y, v * sign]
    const start = sign === 1 ? hi : -lo
    const profile: Vec[] = [
      [start, 3.16, 1.148],
      [nose - 0.48, 3.087, 1.084],
      [nose - 0.361, 2.875, 1.081],
      [nose - 0.297, 2.47, 1.111],
      [nose, 1.24, 1.178],
      [nose + 0.017, 1.071, 1.181],
      [nose + 0.009, 0.945, 1.173],
      [nose - 0.018, 0.661, 1.123],
      [nose - 0.059, 0.498, 1.079],
      [nose - 0.119, 0.302, 1.037],
      [nose - 0.215, 0.195, 0.965],
    ]
    // Wrap the windscreen and bumper around the cab using progressively
    // steeper panels instead of ending the nose in two right angles.
    const arc = [
      [-1, 0.271],
      [-0.952, 0.158],
      [-0.87, 0.071],
      [-0.71, 0],
      [0.71, 0],
      [0.87, 0.071],
      [0.952, 0.158],
      [1, 0.271],
    ]
    const corner = ([u, y, w]: Vec, index: number) => {
      const [offset, setback] = arc[index]
      return p(u - Math.min(setback, (u - start) * 0.95), y, w * offset)
    }
    for (let k = 1; k < profile.length; k++) {
      const window = k === 3 || k === 4
      const colour = window ? 0x192631 : k === 1 ? white : k === 5 || (k >= 7 && k <= 8) ? dark : red
      const type = window ? S.darkGlass : S.car
      const [, h] = profile[k - 1],
        [, y] = profile[k]
      for (let a = 1; a < arc.length; a++) {
        const pillar = window && (a === 1 || a === arc.length - 1)
        b.quad(
          corner(profile[k - 1], a),
          corner(profile[k], a),
          corner(profile[k], a - 1),
          corner(profile[k - 1], a - 1),
          pillar ? dark : colour,
          pillar ? S.plain : type,
        )
      }
      for (const side of [1, -1]) {
        const j = side === 1 ? arc.length - 1 : 0
        const a = p(start, h, side * 1.24),
          c = corner(profile[k - 1], j),
          e = corner(profile[k], j),
          f = p(start, y, side * 1.24)
        if (side === 1) b.quad(f, e, c, a, colour, type)
        else b.quad(e, f, a, c, colour, type)
      }
    }
    b.box(...p(nose - 0.312, 2.656, 0), 0.075, 0.31, 1.558, dark)
    if (i === 0) destination(b, nose - 0.263)
    const screen = (y: number, v: number) => p(nose + 0.018 - (y - 1.24) * 0.241, y, v)
    if (i === 0) {
      b.rod(screen(1.263, 0.18), screen(1.795, -0.515), 0.018, 0.011, dark)
      b.rod(screen(1.416, -0.374), screen(2.198, -0.643), 0.025, 0.016, dark)
      b.rod(screen(1.26, 0.579), screen(1.64, 0.102), 0.016, 0.011, dark)
      b.rod(screen(1.38, 0.154), screen(2.019, 0.032), 0.019, 0.016, dark)
    }
    b.quad(
      screen(2.441, 0.793),
      screen(2.441, -0.793),
      screen(2.475, -0.79),
      screen(2.475, 0.79),
      rubber,
      S.metal,
    )
    b.quad(
      screen(1.245, 0.821),
      screen(1.245, -0.821),
      screen(1.301, -0.81),
      screen(1.301, 0.81),
      0x202329,
      S.plain,
    )
    const front = (v: number, h: number, offset: number = 0) =>
      p(nose + 0.021 - Math.max(0, Math.abs(v) - 0.78) * 0.395 + (h - 0.875) * 0.12 + offset, h, v)
    for (const side of [-1, 1]) {
      const panel = (
        v1: number,
        v2: number,
        h1: number,
        h2: number,
        d: number,
        ink: number,
        kind: number,
      ) => {
        const u = side > 0 ? v2 : -v1,
          v = side > 0 ? v1 : -v2
        b.quad(front(u, h1, d), front(v, h1, d), front(v, h2, d), front(u, h2, d), ink, kind)
      }
      panel(0.558, 0.786, 0.615, 0.919, 0.006, 0x131416, S.plain)
      panel(0.786, 0.99, 0.615, 0.919, 0.006, 0x131416, S.plain)
      panel(0.613, 0.784, 0.741, 0.855, 0.013, 0x55585a, S.metal)
      panel(0.784, 0.963, 0.741, 0.855, 0.013, 0x55585a, S.metal)
      panel(0.64, 0.776, 0.774, 0.833, 0.017, i === 0 ? 0xfff5d2 : 0xd31922, S.signal)
      panel(0.8, 0.947, 0.774, 0.833, 0.017, i === 0 ? 0xfff5d2 : 0xd31922, S.signal)
      panel(0.802, 0.94, 0.651, 0.689, 0.028, 0xff8a12, S.signal)
      panel(0.066, 0.63, 1.016, 1.047, 0.008, 0xe4dacf, S.paint)
      b.rod(p(start, 2.36, side * 1.12), p(nose - 0.569, 2.36, side * 1.377), 0.032, 0.032, rubber)
      b.box(...p(nose - 0.569, 2.21, side * 1.377), 0.125, 0.313, 0.122, rubber)
      b.box(...p(nose - 0.566, 2.204, side * 1.377), 0.14, 0.221, 0.134, dark, S.darkGlass)
    }
    b.box(...p(nose - 0.092, 0.359, 0), 0.103, 0.225, 0.722, 0x921622, S.car)
    b.box(...p(nose - 0.031, 0.361, 0), 0.03, 0.167, 0.59, red, S.car)
    for (let j = 0; j < 4; j++)
      b.box(...p(nose - 0.019 + j * 0.006, 0.635 + j * 0.062, 0), 0.039, 0.019, 0.779, 0x4b4a4c, S.metal)
  }
  if (i === 1) {
    for (const v of [-0.52, 0.52]) {
      b.rod([-0.88, 3.44, v], [0.44, 4.536, v], 0.044, 0.039, rubber, S.metal)
      b.rod([0.44, 4.536, v], [-0.691, 5.985, v * 0.6], 0.034, 0.032, rubber, S.metal)
    }
    b.box(-0.691, 5.985, 0, 0.121, 0.068, 1.685, rubber)
  }
  b.box(c, 0.226, 0, width, 0.274, 2.187, dark)
  b.strip(-half + 0.26, 0, half - 0.26, 0, 2.19, 0.016, 0x29292b)
  return b.mesh(material)
}

// Anchors on the surveyed tracks, clockwise around Church, Wellington, York
// and King. The York turn branches off halfway along two longer tracks.
const waypoints: Point[] = [
  [-88.5, -100.6],
  [-87.3, -95.8],
  [-55.9, 7.1],
  [-69.7, 30.6],
  [-299.1, 100.1],
  [-332.2, 110.3],
  [-665.7, 210.7],
  [-752.1, 236.7],
  [-791.2, 227.8],
  [-821.9, 126.6],
  [-807.4, 96.4],
  [-375.7, -32.6],
  [-275.1, -61.9],
  [-203.7, -83],
  [-101.9, -113.1],
  [-97.2, -114.5],
  [-91.7, -111.7],
  [-88.5, -100.6],
]

function route(paving: Paving) {
  const points: Point[] = [waypoints[0]]
  const distances = [0]
  function add(p: Point) {
    const prev = points[points.length - 1]
    const length = Math.hypot(p[0] - prev[0], p[1] - prev[1])
    if (length < 0.1) return
    points.push(p)
    distances.push(distances[distances.length - 1] + length)
  }
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1],
      b = waypoints[i]
    for (const line of paving.streetcar) {
      const n = line.length
      const match = (j: number, p: Point) => line[j] === p[0] && line[j + 1] === p[1]
      if (match(0, a) && match(n - 2, b)) {
        for (let j = 2; j < n - 2; j += 2) add([line[j], line[j + 1]])
        break
      }
      if (match(0, b) && match(n - 2, a)) {
        for (let j = n - 4; j > 0; j -= 2) add([line[j], line[j + 1]])
        break
      }
    }
    add(b)
  }
  const length = distances[distances.length - 1]
  function position(distance: number): Point {
    const s = ((distance % length) + length) % length
    let i = 1
    while (distances[i] < s) i++
    const [a, b] = points[i - 1],
      [x, z] = points[i]
    const mix = (s - distances[i - 1]) / (distances[i] - distances[i - 1])
    return [a + (x - a) * mix, b + (z - b) * mix]
  }
  // Time measured along the route, with lower speeds through the tight
  // junctions. Interpolate at fixed spatial intervals independent of FPS.
  const times = [0]
  const turns = [110, Math.round(length * 0.49), Math.round(length * 0.56), length]
  for (let i = 1; i <= Math.ceil(length); i++) {
    const d = Math.min(i, ...turns.map((t) => Math.abs(t - i)))
    const speed = 2.62 + 5.5 * Math.min(1, Math.max(0, (d - 16) / 38))
    times.push(times[i - 1] + Math.min(length - i + 1, 1) / speed)
  }
  function travelled(t: number) {
    const seconds = t % times[times.length - 1]
    let lo = 0,
      hi = times.length - 1
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (times[mid] < seconds) lo = mid
      else hi = mid
    }
    return lo + ((seconds - times[lo]) / (times[hi] - times[lo])) * Math.min(1, length - lo)
  }
  return { position, travelled, start: times[123], half: times[Math.floor(length * 0.7)] }
}

export function cycleReservations(routes: Route[]) {
  const cycling: number[][] = []
  for (const [a, b, c, d, half, mode] of routes) {
    if (mode === 'shared') continue
    const w = (half - 1.1) / (Math.hypot(c - a, d - b) || 1)
    for (const s of mode === 'double' || mode === 'single' ? [1] : [-1, 1]) {
      const x = (b - d) * w * s,
        z = (c - a) * w * s
      cycling.push([a + x, b + z, c + x, d + z])
    }
  }
  return cycling
}

export function createTransit(
  city: City,
  paving: Paving,
  material: Material,
  walkable?: Walkable,
  routes: Route[] = [],
) {
  const group = new Group()
  group.name = 'Toronto transit'
  const traffic = movingVehicles(material)
  const cars = parkedCars(city, paving, walkable, cycleReservations(routes))
  const path = route(paving)
  const tram = lengths.map((_, i) => tramSection(i, material))
  const fleet = [tram, tram.map((m) => m.clone())]
  group.add(...fleet.flat())
  // Reserve space for both trains when the two sides of the loop come
  // into view together. The remaining triangle budget controls detail.
  const allowance = 20000 * 3 - fleet.flat().reduce((total, m) => total + (m.geometry.index?.count ?? 0), 0)
  const lowCost = carCost(false),
    highCost = carCost(true)
  let parked: Mesh | undefined
  let coarseCars: Car[] = []
  let lastX = Infinity,
    lastZ = Infinity
  function update(t: number, x: number, z: number) {
    const moving = traffic.update(t, x, z)
    const moved = Math.hypot(x - lastX, z - lastZ)
    if (moved > 31 || (moved > 7 && coarseCars.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 13 ** 2))) {
      lastX = x
      lastZ = z
      const distance = (car: Car) => (car.x - x) ** 2 + (car.z - z) ** 2
      const active = cars
        .filter((car) => distance(car) < 160 ** 2)
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, 36)
      if (parked) {
        group.remove(parked)
        parked.geometry.dispose()
        parked = undefined
      }
      coarseCars = []
      if (active.length) {
        const batch = new Batch()
        const slots = Math.floor((allowance - active.length * lowCost) / (highCost - lowCost))
        for (const [i, car] of active.entries()) {
          const detail = i < slots && distance(car) < 76 ** 2
          if (!detail) coarseCars.push(car)
          motorcar(batch, car, detail)
        }
        parked = batch.mesh(material)
        parked.name = 'Parked vehicles'
        group.add(parked)
      }
    }
    for (let j = 0; j < fleet.length; j++) {
      let s = path.travelled(t + (j ? path.half : path.start))
      let [u, v] = path.position(s)
      const visible = Math.hypot(x - u, z - v) < 225
      for (let i = 0; i < lengths.length; i++) {
        const section = fleet[j][i]
        section.visible = visible
        if (!visible) continue
        s -= lengths[i]
        const [a, b] = path.position(s)
        section.position.set((u + a) / 2, roadY, (v + b) / 2)
        section.rotation.y = -Math.atan2(v - b, u - a)
        u = a
        v = b
      }
    }
    return moving
  }
  return { group, traffic: traffic.group, update }
}
