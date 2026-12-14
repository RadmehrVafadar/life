import {
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Material,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import { random, type Point } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// Gooderham Court, 30 Church / 58 Wellington East. Surveyed roof contours
// trace both wings, the parking court and the stair enclosure separately.
const block = [
  -101.9, -29.2, -99.8, -22.2, -98.4, -22.6, -96.6, -16.6, -94.8, -17.1, -92.4, -7.1, -91.3, -7.4, -88.3,
  2.4, -94.4, 4.3, -94.7, 3.5, -107.7, 8, -100.6, 29.3, -99.8, 29.7, -81.8, 23.5, -85.1, 12.5, -83.5, 12,
  -88.7, -5, -71.4, -10.7, -78.2, -35.2, -79, -35.7,
]
const stair = [-84.7, -8.1, -88, -18.6, -93.9, -16.8, -90.6, -6.2]
const seats = [5.1, 14.12]
const metal = 0x625c50,
  coping = 0x464641,
  brass = 0x998769
const arcadeHeight = 4.08
const floorHeight = 2.535
const brickWhite = 0xffefe0
const brickSize = 2.25
const signNames = ['Wellington', 'DW.', 'Dentistry', 'Gooderham', 'SUBWAY', 'RC Coffee', 'Valet']

function point(x: number, z: number, theta: number, u: number, d: number): Point {
  return [x + Math.cos(theta) * u - Math.sin(theta) * d, z + Math.sin(theta) * u + Math.cos(theta) * d]
}

function edge(r: number[], i: number) {
  const start = 2 * i,
    end = (start + 2) % r.length
  const x = r[start],
    z = r[start + 1],
    dx = r[end] - x,
    dz = r[end + 1] - z
  const yaw = Math.atan2(dz, dx),
    width = Math.hypot(dx, dz)
  const at = (u: number, d: number) => point(x, z, yaw, u, d)
  const p = (u: number, y: number, d: number): Vec => {
    const [a, b] = at(u, d)
    return [a, y, b]
  }
  return { width, yaw, at, p }
}
export const wellingtonFootprints = [
  block,
  ...seats.map((x) => {
    const { at } = edge(block, 12)
    return [...at(x - 1.54, 2.53), ...at(x + 1.54, 2.53), ...at(x + 1.54, 3.54), ...at(x - 1.54, 3.54)]
  }),
]

export function omitWellington(x: number, z: number, h: number) {
  return (
    (h === 25 && Math.hypot(x + 89.55, z + 3) < 0.6) || (h === 29.5 && Math.hypot(x + 89.3, z + 12.4) < 0.6)
  )
}

type Model = { shell: Batch; glazing: Batch; lettering: Batch }
function wall(model: Model, r: number[], i: number) {
  const { width, yaw, p, at } = edge(r, i)
  const { shell: b } = model
  const box = (
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    deep: number,
    tint: number,
    k = 0,
  ) => {
    b.box(...p(u, y, d), w, h, deep, tint, k, yaw)
  }
  const panel = (u: number, y: number, d: number, w: number, h: number, color: number, k = 0, out = b) => {
    out.quad(
      p(u - w / 2, y - h / 2, d),
      p(u + w / 2, y - h / 2, d),
      p(u + w / 2, y + h / 2, d),
      p(u - w / 2, y + h / 2, d),
      color,
      k,
    )
  }
  function brick(a: number, c: number, base: number, top: number, d = 0, tint = brickWhite) {
    if (c <= a || top <= base) return
    b.quad(
      p(a, base, d),
      p(c, base, d),
      p(c, top, d),
      p(a, top, d),
      tint,
      S.brick,
      (c - a) / brickSize,
      (top - base) / brickSize,
      a / brickSize,
      base / brickSize,
    )
  }
  function jamb(u: number, base: number, top: number, d: number, D: number, tint = 0xd9c5ae) {
    b.quad(
      p(u, base, d),
      p(u, base, D),
      p(u, top, D),
      p(u, top, d),
      tint,
      S.brick,
      Math.abs(D - d) / brickSize,
      (top - base) / brickSize,
      0,
      base / brickSize,
    )
  }
  const slab = (a: number, c: number, y: number, d: number, D: number, color: number) => {
    b.quad(p(a, y, d), p(c, y, d), p(c, y, D), p(a, y, D), color)
  }
  return { b, width, yaw, p, box, panel, at, brick, jamb, slab, model }
}
type Wall = ReturnType<typeof wall>

function roundSign(f: Wall, x: number, index: number) {
  const { p, b, model } = f
  const y = 3.23,
    r = 0.687
  b.rod(p(x, y, 0.09), p(x, y, 0.322), r, r, index === 4 ? 0x14573d : 0x262624, S.metal, 24)
  const sheet = model.lettering
  sheet.quad(
    p(x - r, y - r, 0.325),
    p(x + r, y - r, 0.325),
    p(x + r, y + r, 0.325),
    p(x - r, y + r, 0.325),
    0xffffff,
    0,
    0.249,
    0.497,
    ((index % 4) + 0.002) / 4,
    (1 - Math.floor(index / 4) + 0.003) / 2,
  )
}

// Each storefront is an open arc, with masonry soffit, deep reveals, glazing
// and fittings set behind it. The spandrel's UVs follow the brick courses.
function arch(f: Wall, index: number, n: number, church: boolean) {
  const { b, p, brick, jamb, slab, panel, box, model } = f
  const pitch = f.width / n,
    x = pitch * (index + 0.5),
    radius = pitch * 0.409,
    spring = 1.82
  const left = x - radius,
    right = x + radius,
    front = 0.095,
    rear = -0.36
  const back = -1.46
  brick(x - pitch / 2, left, 0, arcadeHeight, front)
  brick(right, x + pitch / 2, 0, arcadeHeight, front)
  jamb(left, 0, spring, front, rear)
  jamb(right, 0, spring, rear, front)
  for (let j = 0; j < 20; j++) {
    const arc = (k: number): Point => [
      x - radius * Math.cos((k * Math.PI) / 20),
      spring + radius * Math.sin((k * Math.PI) / 20),
    ]
    const [a, h] = arc(j),
      [c, t] = arc(j + 1)
    b.quad(
      p(a, h, front),
      p(c, t, front),
      p(c, arcadeHeight, front),
      p(a, arcadeHeight, front),
      brickWhite,
      S.brick,
    )
    const k = b.tiles.length - 12
    for (const [v, [u, y]] of [
      [a, h],
      [c, t],
      [c, arcadeHeight],
      [a, arcadeHeight],
    ].entries()) {
      b.tiles[k + v * 3] = u / brickSize
      b.tiles[k + v * 3 + 1] = y / brickSize
    }
    b.quad(
      p(a, h, rear),
      p(c, t, rear),
      p(c, t, front),
      p(a, h, front),
      0xa59489,
      S.brick,
      (Math.PI * radius) / 20 / brickSize,
      0.2,
    )
  }
  slab(x - pitch / 2, x + pitch / 2, 3.7, back, front, 0x625849)
  slab(x - pitch / 2, x + pitch / 2, 0.061, front, back, 0xaba190)
  // Warm dark interior, independently furnished. No billboard shop photographs.
  const paper = church && index === 5
  const entry = index % 2 === 1
  const doorway = church && index === 0
  const color = paper ? 0xbcb7a9 : doorway ? 0x382624 : 0x645540
  panel(x, 1.92, back - 0.99, pitch + 0.01, 3.9, color, entry && !paper ? S.lamp : S.plain)
  slab(x - pitch / 2, x + pitch / 2, 0, back, back - 1, 0x5b5547)
  jamb(x - pitch / 2, 0, 3.79, back - 0.99, back + 0.11, 0x897363)
  box(x, 2.65, back, pitch, 0.17, 0.12, coping)
  box(x, 0.18, back, pitch, 0.24, 0.132, metal)
  for (const u of [x - pitch / 2, x + pitch / 2, x + (entry ? 0.37 : -0.58)]) {
    box(u, 1.83, back, 0.096, 3.65, 0.16, metal, S.metal)
  }
  if (entry) {
    box(x - 0.64, 1.47, back, 0.066, 2.43, 0.128, metal, S.metal)
    box(x + 0.25, 1.15, back + 0.14, 0.035, 0.74, 0.065, brass, S.metal)
  } else {
    box(x, 1.05, back - 0.51, radius * 1.2, 0.095, 0.74, 0x817057)
    box(x, 0.61, back - 0.51, radius, 0.86, 0.62, 0x453e37)
    for (let j = 0; j < 3; j++)
      box(x + 0.29 * (j - 1), 1.17, back - 0.52, 0.21, 0.15, 0.2, [0x786947, 0xcfba9c, 0x7b6c5e][j])
  }
  if (!church && index > 1) {
    panel(x, 1.55, back - 0.19, pitch, 1.41, 0x232025)
    panel(x, 2.15, back - 0.17, pitch, 0.027, 0xb3a58f)
    const offset = index % 2 === 0 ? 0.23 : -0.42
    model.lettering.quad(
      p(x + offset - 0.43, 1.44, back + 0.06),
      p(x + offset + 0.43, 1.44, back + 0.06),
      p(x + offset + 0.43, 1.97, back + 0.06),
      p(x + offset - 0.43, 1.97, back + 0.06),
      0xffffff,
      0,
      0.24,
      0.3,
      0.755,
      0.1,
    )
  }
  if (church && index >= 2 && index < 5) {
    for (const y of [1.46, 1.95, 2.33]) {
      box(x, y, back - 0.79, pitch * 0.77, 0.06, 0.25, brass)
      for (let j = -3; j <= 3; j++)
        box(x + 0.286 * j, y + 0.12, back - 0.81, 0.205, 0.17, 0.151, j % 3 === 0 ? 0x8d391b : 0xd9b98a)
    }
  }
  panel(x, 1.92, back + 0.028, pitch - 0.1, 3.43, 0xb4beb8, 0, model.glazing)
  box(x, 3.648, -0.93, 0.31, 0.028, 0.16, 0xf3dcb6, S.lamp)
  if (index % 2 === 1) roundSign(f, index * pitch, church ? 3 + (index - 1) / 2 : (index - 1) / 2)
}

function bay(f: Wall, x: number, y: number, light: number, rng: () => number) {
  const { b, p, model } = f
  const edge: Point[] = [
    [-1.57, 0.0],
    [-0.92, 0.81],
    [0.92, 0.81],
    [1.57, 0],
  ]
  const tints = [0xfffff6, 0x9ca7a9, 0xe6ece8, 0xf0eadd, 0x466273]
  const frame = 0x615f53
  const lower = y + 0.34,
    top = y + floorHeight - 0.058
  const shade = tints[Math.floor(rng() * tints.length)]
  const lit = rng() < 0.18
  f.panel(x, y + 1.36, -0.38, 3.14, 2.3, lit ? 0xb78257 : 0x343533, lit ? S.lamp : S.plain)
  for (let j = 0; j < 3; j++) {
    const [a, d] = edge[j],
      [c, D] = edge[j + 1]
    const facet = (h: number, t: number, offset: number, color: number, k = 0, out = b) => {
      out.quad(
        p(x + a, h, d + offset),
        p(x + c, h, D + offset),
        p(x + c, t, D + offset),
        p(x + a, t, d + offset),
        color,
        k,
      )
    }
    facet(y, lower, 0.005, light, S.metal)
    facet(lower, top, -0.006, j === 1 ? 0xf5f9ff : 0xa0bcde, 0, model.glazing)
    facet(top, y + floorHeight, 0, frame, S.metal)
    facet(lower, lower + 0.044, 0.014, frame, S.metal)
    facet(y + 1.04, y + 1.096, 0.014, frame, S.metal)
    facet(y + 0.06, y + 0.093, 0.014, 0xb7a379, S.metal)
    if (rng() > 0.3) facet(lower, y + 1.03, -0.077, shade)
    if (rng() > 0.39) {
      const h = y + 1.13 + rng() * 1.18
      facet(h, top, -0.101, shade)
      facet(h, h + 0.041, -0.081, 0x414745)
      if (h < y + 1.7 && rng() < 0.6) {
        for (let i = 0; i < 9; i++) {
          const u = (i + 0.37) / 9
          b.rod(
            p(x + a + (c - a) * u, h, d + (D - d) * u - 0.075),
            p(x + a + (c - a) * u, top, d + (D - d) * u - 0.075),
            0.009,
            0.009,
            0x626961,
            0,
            3,
          )
        }
      }
    }
    f.box(x + a, (lower + top) / 2, d, 0.059, top - lower, 0.075, frame, S.metal)
  }
  f.box(x + 1.57, (lower + top) / 2, 0, 0.059, top - lower, 0.075, frame, S.metal)
  f.box(x, (top + y + 1.03) / 2, 0.818, 0.048, top - y - 1.03, 0.057, frame, S.metal)
  b.quad(p(x - 1.57, y, 0), p(x + 1.57, y, 0), p(x + 0.92, y, 0.82), p(x - 0.92, y, 0.82), 0x464744)
}

function window(f: Wall, x: number, y: number, rng: () => number) {
  const { p, panel, box, b, model, slab, jamb } = f
  const top = y + 2.01,
    low = y + 0.08
  jamb(x - 0.571, low, top, 0, -0.227)
  jamb(x + 0.571, low, top, -0.227, 0)
  slab(x - 0.571, x + 0.571, low, 0.03, -0.23, metal)
  slab(x - 0.571, x + 0.571, top, -0.23, 0.02, coping)
  const h = rng() > 0.4 ? low + 0.53 + rng() * 0.72 : low + 1.81
  panel(x, (top + low) / 2, -0.33, 1.2, top - low, 0x493f39)
  panel(x, (top + h) / 2, -0.24, 1.12, top - h, rng() > 0.5 ? 0xfffae9 : 0xbcc5c1)
  panel(x, (top + low) / 2, -0.21, 1.142, top - low, 0xadc9d4, 0, model.glazing)
  for (const t of [low, low + 0.66, top]) box(x, t, -0.15, 1.17, 0.062, 0.13, metal, S.metal)
  for (let j = 0; j < 9; j++) {
    const u = x - 0.51 + j * 0.127
    b.quad(
      p(u - 0.013, low, -0.045),
      p(u + 0.013, low, -0.045),
      p(u + 0.013, low + 0.66, -0.045),
      p(u - 0.013, low + 0.66, -0.045),
      metal,
      S.metal,
    )
  }
  panel(x - 0.91, top - 0.09, 0.016, 0.26, 0.129, brass)
  for (const side of [-1, 1]) panel(x - 0.91 + side * 0.055, top - 0.09, 0.02, 0.076, 0.084, charcoal)
}
const charcoal = 0x232826

function addresses(f: Wall, church: boolean) {
  const n = church ? 8 : 6,
    pitch = f.width / n
  const rng = random(church ? 30 : 58)
  const levels = 8,
    cap = arcadeHeight + floorHeight * levels
  f.box(f.width / 2, arcadeHeight, 0.015, f.width + 0.19, 0.083, 0.38, coping, S.metal)
  f.box(f.width / 2, arcadeHeight - 0.076, 0.077, f.width, 0.046, 0.053, 0x422f25)
  for (let i = 0; i < n; i++) {
    arch(f, i, n, church)
    const x = (i + 0.5) * pitch
    const projecting = church ? i % 2 === 1 : i % 2 === 0
    if (projecting) {
      f.brick(x - pitch / 2, x + pitch / 2, arcadeHeight, cap, -0.431, 0x806856)
      for (let level = 0; level < levels; level++) {
        bay(
          f,
          x,
          arcadeHeight + level * floorHeight,
          [0xb6a078, 0xa59071, 0xb19b7a][Math.floor(3 * rng())],
          rng,
        )
      }
      f.b.quad(
        f.p(x - 1.57, cap, 0),
        f.p(x - 0.92, cap, 0.81),
        f.p(x + 0.92, cap, 0.81),
        f.p(x + 1.57, cap, 0),
        metal,
        S.metal,
      )
    } else {
      f.brick(x - pitch / 2, x - 0.571, arcadeHeight, cap)
      f.brick(x + 0.571, x + pitch / 2, arcadeHeight, cap)
      for (let level = 0; level < levels; level++) {
        const y = arcadeHeight + level * floorHeight
        f.brick(x - 0.571, x + 0.571, y, y + 0.08)
        f.brick(x - 0.571, x + 0.571, y + 2.01, y + floorHeight)
        window(f, x, y, rng)
      }
    }
  }
  f.brick(0, f.width, cap, 25)
  f.box(f.width / 2, 24.94, 0.007, f.width, 0.027, 0.062, 0x5c4436)
}

function blindReturn(f: Wall, i: number) {
  const { width, brick, box, panel, jamb, slab } = f
  const rng = random(1229 + i)
  brick(0, width, -0.08, 25, 0, 0xf4e3d6)
  // The big party walls over the parking court are nearly blind. Shallow
  // projecting shafts and vertical expansion joints break up the brickwork.
  const offsets = i === 13 ? [7.48] : i === 15 ? [1.6] : i === 16 ? [6.2, 12.8] : []
  for (const u of offsets) {
    const w = i === 16 ? 1.85 : 2.51
    const a = u - w / 2,
      c = u + w / 2
    const low = i === 16 ? 2.48 : 0.09
    jamb(a, low, 25, 0, 0.287)
    jamb(c, low, 25, 0.287, 0)
    brick(a, c, low, 25, 0.287, 0xf8e9d8)
    brick(a - 0.08, a, low, 25, 0.007, 0xa1877d)
    brick(c, c + 0.1, low, 25, 0.007, 0x8e7565)
    slab(a, c, low, 0, 0.287, 0x594336)
    box(u, 25.02, 0.125, w + 0.08, 0.076, 0.427, coping, S.metal)
  }
  if (i === 13) {
    box(1.32, 12.5, 0.09, 0.077, 25, 0.089, 0x5a3828, S.metal)
    for (let j = 0; j < 9; j++) box(1.32, 1.31 + j * 2.6, 0.128, 0.15, 0.031, 0.04, brass)
  }
  if (i === 16) {
    box(3.6, 1.29, 0.06, 1.14, 2.47, 0.15, 0x4b3629)
    panel(3.6, 1.23, 0.142, 0.963, 2.34, 0x322c28)
    box(3.97, 1.1, 0.19, 0.07, 0.089, 0.086, brass, S.metal)
    for (const u of [1.1, 4.7, 9.8, 16.94]) {
      box(u, 2.85, 0.107, 0.36, 0.143, 0.32, metal, S.metal)
      box(u, 2.795, 0.136, 0.291, 0.067, 0.244, 0xeed5b5, S.lamp)
    }
  }
  if (i === 13 || i === 15 || i === 16) {
    for (let j = 0; j < 8; j++) {
      const u = rng() * (width - 0.6) + 0.3
      const y = 14 + 9 * rng()
      panel(u, y, 0.007, 0.176, 0.102, 0xc48e6d)
      panel(u, y, 0.011, 0.092, 0.066, 0x774839)
    }
    brick(0, width, -0.1, 0.315, 0.006, 0x9f8073)
    brick(0, width, 24.38, 24.57, 0.008, 0xd1ada0)
  }
  // Discreet service openings only on the inner and rear wings.
  if (i <= 10 || i === 19)
    for (let j = 1; j < Math.floor(width / 3); j++) {
      const u = j * 3
      for (let k = 0; k < 8; k++) {
        const h = 5.31 + k * floorHeight
        panel(u, h, 0.014, 1.12, 1.58, 0x344147, S.darkGlass)
        panel(u, h, 0.023, 0.053, 1.59, metal, S.metal)
        box(u, h - 0.84, 0.032, 1.25, 0.098, 0.19, brass, S.metal)
      }
    }
}

function courtyard(f: Wall) {
  const { p, b, box } = f
  for (const x of seats) {
    const d = 3.06
    b.rod(p(x, 0.023, d), p(x, 0.054, d), 0.524, 0.51, 0x6a5341, S.metal, 14)
    for (let j = 0; j < 12; j++) {
      const spot = (i: number, y: number) =>
        p(x + 0.393 * Math.cos((i * Math.PI) / 6), y, d + 0.393 * Math.sin((i * Math.PI) / 6))
      b.rod(spot(j, 0.03), spot(j, 0.888), 0.018, 0.014, 0x734832, S.metal, 4)
      for (const y of [0.18, 0.88]) b.rod(spot(j, y), spot(j + 1, y), 0.021, 0.021, 0x643721, S.metal, 4)
    }
    for (const side of [-1, 1]) {
      const u = x + side * 0.976
      const paint = side > 0 ? 0xa3222c : 0x355a49
      for (let j = -3; j <= 3; j++) {
        const y = 1.097 - 0.022 * j * j
        const a = d + j * 0.091
        b.quad(
          p(u - 0.21 * side, 0.2, a - 0.039),
          p(u - 0.21 * side, 0.2, a + 0.039),
          p(u - 0.41 * side, y, a + 0.039),
          p(u - 0.41 * side, y, a - 0.039),
          paint,
          S.paint,
        )
        box(u + j * 0.083 * side, 0.372 + 0.017 * j, d, 0.079, 0.041, 0.673, paint, S.paint)
      }
      for (const j of [-1, 1]) {
        box(u, j * 0.009 + 0.574, d + 0.339 * j, 0.83, 0.062, 0.149, paint, S.paint)
        box(u + side * 0.26, 0.3, d + 0.311 * j, 0.123, 0.556, 0.081, paint, S.paint)
        b.rod(
          p(u - side * 0.416, 0.041, d + j * 0.26),
          p(u + side * 0.26, 0.44, d + j * 0.26),
          0.058,
          0.061,
          paint,
          S.paint,
          4,
        )
      }
    }
  }
}

function top(model: Model) {
  const { shell: b } = model
  b.floor([block], 24.87, 0x6d6c66, S.concrete, 5.55)
  b.floor([stair], 29.5, 0x817d74, S.concrete, 5)
  for (let i = 0; i < stair.length / 2; i++) {
    const f = wall(model, stair, i)
    f.brick(0, f.width, 24.82, 29.48)
    f.box(f.width / 2, 29.49, 0, f.width + 0.08, 0.105, 0.2, coping, S.metal)
  }
  for (const [x, z] of [
    [-91, 14],
    [-89, 18],
    [-78.86, -17],
    [-82, -26],
    [-92, -24],
  ]) {
    b.box(x, 25.31, z, 1.91, 0.894, 3.22, zinc, S.metal, -0.295)
    b.rod([x, 25.78, z], [x, 25.91, z], 0.67, 0.74, metal, S.metal, 12)
    b.rod([x, 25.91, z], [x, 25.91, z + 0.002], 0.67, 0.02, charcoal, 0, 12)
  }
}
const zinc = 0x857e72

function signs(model: Model) {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.textAlign = 'center'
  for (const [i, label] of signNames.entries()) {
    ctx.save()
    ctx.translate(128 + (i % 4) * 256, 128 + Math.floor(i / 4) * 256)
    ctx.fillStyle = ['#e3e1d9', '#17171b', '#1b1d21', '#1c5848', '#08763a', '#1f2025', '#ddd9cd'][i]
    ctx.beginPath()
    ctx.arc(0, 0, 126, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = i === 0 || i === 6 ? '#446178' : '#f5f4ec'
    if (i === 4) {
      ctx.font = 'italic bold 51px Arial'
      ctx.fillText('SUB', -51, 15, 99)
      ctx.fillStyle = '#efb729'
      ctx.fillText('WAY', 49, 15, 110)
    } else if (i === 1) {
      ctx.font = 'bold 67px Arial'
      ctx.fillText(label, 0, 21)
    } else if (i === 5) {
      ctx.font = 'bold 81px Georgia, serif'
      ctx.fillText('RC', 0, 9)
      ctx.font = 'bold 27px Arial'
      ctx.fillText('C O F F E E', 0, 56)
    } else {
      ctx.font = i === 2 ? 'bold 32px Arial' : 'bold 36px Georgia,serif'
      ctx.fillText(i === 2 ? 'DENTISTRY' : label, 0, -1, 211)
      ctx.font = i === 2 ? '25px Arial' : '28px Georgia,serif'
      ctx.fillText(['Health', '', 'WELLINGTON', 'Court', '', '', 'Cleaners'][i], 0, 39, 196)
    }
    ctx.restore()
  }
  ctx.fillStyle = '#ede8e1'
  ctx.font = 'bold 79px Arial'
  ctx.fillText('DW.', 896, 413, 223)
  const map = new CanvasTexture(canvas)
  map.anisotropy = 4
  map.colorSpace = SRGBColorSpace
  const letters = model.lettering
  const mesh = letters.mesh(new MeshStandardMaterial({ map, alphaTest: 0.46, roughness: 0.77 }))
  mesh.geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      letters.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  mesh.name = 'Church and Wellington round shop signs'
  return mesh
}

export function createWellington(material: Material) {
  const model = { shell: new Batch(), glazing: new Batch(), lettering: new Batch() }
  for (let i = 0; i < block.length / 2; i++) {
    const f = wall(model, block, i)
    if (i === 12 || i === 17) addresses(f, i === 17)
    else blindReturn(f, i)
    if (i === 12) courtyard(f)
    f.box(f.width / 2, 25.025, 0, f.width + 0.05, 0.082, 0.164, coping, S.metal)
  }
  top(model)
  const court = new Group()
  court.name = 'Gooderham Court'
  const shell = model.shell.mesh(material, true)
  shell.name = 'Wellington arcade and brick wings'
  const glass = model.glazing.mesh(
    new MeshStandardMaterial({
      color: 0xb4c0c6,
      roughness: 0.116,
      metalness: 0.71,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
      side: DoubleSide,
      vertexColors: true,
      envMapIntensity: 1.66,
    }),
  )
  glass.material.forceSinglePass = true
  glass.name = 'Bay windows and recessed storefront glazing'
  court.add(shell, glass)
  const labels = signs(model)
  if (labels) court.add(labels)
  return court
}
