import {
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LOD,
  type Material,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import type { Point } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// City of Toronto 3D Massing, building 2980. The survey frame is centred on
// the north entrance. Local +X runs toward Market Street, -Z to The Esplanade.
const origin = [121.13, -31.04]
const angle = Math.PI - 0.3135
const c = Math.cos(angle),
  s = Math.sin(angle)
const bay = 104.92 / 16
const depth = 16 * bay
const deck = 26.8
const ox = 0x34473e
const enamel = 0x214034
const stone = 0xd0c5ae
const maroon = 0x612821
const glass = 0x263739
const slate = 0x566261
const iron = 0x343638
const pots = [-13.55, -8.46, -2.89, 2.89, 8.46, 13.55]
const tables = [6.4, 10.2, 14, 17.8, 21.6]

function footprint(x: number, z: number, w: number, d: number) {
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].flatMap(([a, b]) => [
    origin[0] + c * (x + a / 2) - s * (z + b / 2),
    origin[1] + s * (x + a / 2) + c * (z + b / 2),
  ])
}
export const marketFootprints = [
  footprint(0, -depth / 2, 43.3, depth),
  footprint(0, 0.28, 15.4, 0.6),
  ...pots.map((x) => footprint(x, 1.04, 0.88, 0.88)),
  ...tables.map((z) => footprint(24.47, -z, 2.3, 1.2)),
  ...Array.from({ length: 9 }, (_, i) => footprint((i - 4) * 5.19, -depth - 3.59, 0.53, 0.61)),
  ...[-1, 1].flatMap((i) => [
    footprint(deck * i, -depth / 2, 0.15, depth - 1.5),
    footprint(21.8 * i, -depth / 2, 0.38, depth),
  ]),
]

export function omitMarket(x: number, z: number, height: number) {
  return height > 10 && height < 24 && Math.hypot(x - 137.3, z - 18.85) < 1
}

// The curved roof and central pitched monitor share the municipal cross-section.
const halfRoof: Point[] = [
  [0, 22.3],
  [7.15, 20.9],
  [7.15, 18.49],
  [9.42, 17.8],
  [11.62, 16.92],
  [13.75, 15.87],
  [15.77, 14.64],
  [17.69, 13.24],
  [19.49, 11.69],
  [21.15, 10],
]
const roof = halfRoof
  .slice(1)
  .reverse()
  .map(([x, y]): Point => [-x, y])
  .concat(halfRoof)

function shell(b: Batch, detail: boolean) {
  for (let i = 0; i < roof.length - 1; i++) {
    const [x, y] = roof[i],
      [u, v] = roof[i + 1]
    const lightwell = x === u
    b.quad(
      [x, y, 0],
      [u, v, 0],
      [u, v, -depth],
      [x, y, -depth],
      lightwell ? glass : slate,
      lightwell ? S.darkGlass : S.metal,
    )
    if (lightwell) continue
    // Masonry face on Front, standing-seam metal at the loading dock.
    b.quad(
      [x, 9.99, 0],
      [u, 9.99, 0],
      [u, v, 0],
      [x, y, 0],
      0xf3eee6,
      S.brick,
      (u - x) / 2.3,
      (y + v - 19.98) / 4.6,
      x / 2.3,
      9.99 / 2.3,
    )
    b.quad([u, 9.99, -depth], [x, 9.99, -depth], [x, y, -depth], [u, v, -depth], 0x4b4c48, S.paint)
    for (const z of [0.05, -depth - 0.05]) {
      b.quad([x, y - 0.24, z], [u, v - 0.24, z], [u, v + 0.07, z], [x, y + 0.07, z], ox, S.metal)
      b.quad(
        [x, y + 0.06, z],
        [u, v + 0.06, z],
        [u, v + 0.06, z - Math.sign(z) * 0.32],
        [x, y + 0.06, z - Math.sign(z) * 0.32],
        slate,
        S.metal,
      )
    }
    if (detail) {
      for (let j = Math.ceil(x / 0.31); j < u / 0.31; j++) {
        const local = j * 0.31,
          top = y + ((local - x) / (u - x)) * (v - y)
        b.wall(
          local + 0.026,
          -depth - 0.03,
          local - 0.026,
          -depth - 0.03,
          10,
          top - 0.15,
          0x333838,
          S.metal,
        )
      }
      for (let j = 0; j < 16; j++) {
        const z = -(j + 0.5) * bay
        b.quad(
          [x, y + 0.018, z],
          [u, v + 0.018, z],
          [u, v + 0.018, z - 0.058],
          [x, y + 0.018, z - 0.058],
          0x333e40,
          S.metal,
        )
      }
    }
  }
  b.wall(-21.35, 0, 21.35, 0, -0.1, 10, 0xfaeee4, S.brick, 42.7 / 2.3, 10.1 / 2.3, -21.35 / 2.3, -0.1 / 2.3)
  b.wall(21.35, -depth, -21.35, -depth, -0.1, 10, 0xeddfd0, S.brick, 42.7 / 2.3, 10.1 / 2.3)
  for (const side of [-1, 1]) {
    b.box(side * 7.15, 20, -depth * 0.5, 0.16, 0.88, depth, ox, S.metal)
    if (detail)
      for (let i = 0; i <= 32; i++) b.box(side * 7.15, 19.52, (-bay * i) / 2, 0.14, 2.24, 0.12, ox)
    const x = side * 5.68
    b.box(x, 21.73, -1.5, 1.11, 1.94, 1.11, 0xf4ede2, S.brick)
    b.box(x, 22.71, -1.5, 1.22, 0.12, 1.22, stone)
    b.rod([x, 22.77, -1.5], [x, 23.45, -1.5], 0.17, 0.1, stone)
  }
}

function beam(b: Batch, p: Vec, q: Vec, r: number, color: number) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    len = Math.hypot(dx, dy) || 1
  const along = ([x, y, z]: Vec, v: number): Vec => [x - (v * dy) / len, y + (v * dx) / len, z]
  b.quad(along(p, -r), along(q, -r), along(q, r), along(p, r), color, S.metal)
}

// Elliptical brickwork and real glazing bars stay legible obliquely.
function windowBay(
  b: Batch,
  x: number,
  z: number,
  w: number,
  sill: number,
  spring: number,
  rise: number,
  bars: number,
  frame = ox,
  fill = glass,
) {
  const t = z + 0.024
  const apex = (i: number) => spring + rise * Math.sqrt(Math.max(0, 1 - (2 * i - 1) ** 2))
  const n = bars >= 6 ? 12 : 16
  for (let i = 0; i < n; i++) {
    const x0 = x + w * (i / n - 0.5),
      x1 = x + w * ((i + 1) / n - 0.5)
    const y = apex(i / n),
      v = apex((i + 1) / n)
    b.quad([x0, sill, z], [x1, sill, z], [x1, v, z], [x0, y, z], fill, S.darkGlass)
    beam(b, [x0, y, t], [x1, v, t], 0.068, frame)
  }
  for (let i = 0; i <= bars; i++) {
    const u = x + w * (i / bars - 0.5)
    const r = i % 3 === 0 || i === bars ? 0.051 : 0.021
    b.wall(u - r, t, u + r, t, sill, apex(i / bars), frame, S.metal)
  }
  for (const v of [sill, spring]) {
    b.wall(x - w / 2, t, x + w / 2, t, v - 0.059, v + 0.059, frame, S.metal)
  }
  if (bars > 4)
    for (let j = 1; j < 5; j++) {
      const y = sill + (j * (spring - sill)) / 5
      b.wall(x - w / 2, t, x + w / 2, t, y - 0.024, y + 0.024, frame, S.metal)
    }
  b.box(x, sill - 0.045, z, w + 0.2, 0.095, 0.21, 0x785341)
}

function historicEntrance(b: Batch) {
  b.wall(-7.7, 0.52, 7.7, 0.52, 0, 5.86, 0xfff9e9, S.stone, 2.34, 1.41)
  b.wall(-7.7, 0.51, 7.7, 0.51, 5.86, 14.64, 0xffebe0, S.brick, 15.4 / 2.3, 8.78 / 2.3)
  for (let i = 0; i < 11; i++) {
    for (let j = 0; j < 12; j++) {
      const x = -7.7 + j * 1.4 - (i % 2) * 0.7
      if (x < -7.7 || x > 7.7) continue
      b.wall(x - 0.01, 0.527, x + 0.01, 0.527, i * 0.52, (i + 1) * 0.52, 0x655a48)
    }
    b.wall(-7.7, 0.529, 7.7, 0.529, i * 0.52, i * 0.52 + 0.019, 0x655a48)
  }
  for (const x of [-7.26, -3.38, 3.38, 7.26]) {
    b.box(x, 10.28, 0.43, 0.86, 8.73, 0.27, stone)
    b.wall(x - 0.43, 0.571, x + 0.43, 0.571, 5.92, 14.64, 0xfff0cf, S.stone, 0.19, 2.11)
    b.box(x, 14.14, 0.56, 1.03, 0.21, 0.21, stone)
  }
  for (const y of [5.85, 10.14, 14.34]) {
    b.wall(-7.7, 0.576, 7.7, 0.576, y - 0.24, y + 0.23, 0xfff0cc, S.stone, 2.21, 0.11, 0, 0.26)
  }
  for (const x of [-5.32, -1.47, 1.47, 5.32])
    for (const y of [8.05, 12.09]) {
      const h = y < 10 ? 2.53 : 1.98
      b.box(x, y, 0.537, 1.48, h, 0.2, maroon)
      b.wall(x - 0.54, 0.647, x + 0.54, 0.647, y - h * 0.412, y + h * 0.412, 0x364651, S.darkGlass)
      b.wall(x - 0.54, 0.65, x + 0.54, 0.65, y + h * 0.19, y + h * 0.21, maroon)
      b.box(x, y - h / 2, 0.636, 1.66, 0.132, 0.33, 0x968571)
      for (const s of [-1, 1]) b.box(x + s * 0.56, y - h / 2 - 0.12, 0.6, 0.12, 0.33, 0.17, 0x957762)
    }
  for (const x of [-5.19, 0, 5.19]) {
    const r = x === 0 ? 2.24 : 1.41
    const frame = x === 0 ? iron : maroon
    const h = x === 0 ? 3.27 : 3.5
    const pt = (a: number, R: number): Vec => [
      x + R * Math.cos(a),
      h + R * Math.sin(a) * 0.92,
      R === r ? 0.637 : 0.61,
    ]
    for (let i = 0; i < 17; i++) {
      const a = (i * Math.PI) / 17,
        u = a + 0.181
      b.quad(
        pt(a, r + 0.38),
        pt(u, r + 0.38),
        pt(u, r - 0.015),
        pt(a, r - 0.015),
        i % 2 === 0 ? 0xc7beae : 0xbeb6a6,
      )
      beam(b, pt(a, r), pt(u, r), 0.074, frame)
    }
    windowBay(b, x, 0.57, r * 2, 0, h, r * 0.92, x === 0 ? 4 : 2, frame, 0x182122)
    if (x === 0) {
      b.wall(-2.18, 0.585, 2.18, 0.585, 0.03, 2.56, 0x616d76, S.cafe, 0.31, 0.86, 0.348, 0.06)
      for (let side = -1; side <= 1; side += 2)
        for (let j = -7; j <= 7; j++) {
          const a = j * 0.46,
            m = 1 / (r * 0.92) ** 2 + 1 / r ** 2
          const len = (Math.sqrt(Math.max(0, m - (a / (r * 0.92 * r)) ** 2)) - (side * a) / r ** 2) / m
          if (len > 0 && Math.abs(a) < r)
            beam(b, [a, h, 0.622], [a + side * len, h + len, 0.622], 0.019, 0x696c68)
        }
      b.box(0, 2.74, 0.64, 4.53, 0.49, 0.19, 0x757977, S.metal)
      for (let j = -2; j <= 2; j++) {
        b.box(j * 1.11, 1.24, 0.635, 0.08, 2.55, 0.13, 0x8d8d85, S.metal)
        if (j !== 0) b.box(j * 1.11 - Math.sign(j) * 0.13, 1.1, 0.71, 0.045, 0.62, 0.12, 0xb4ae9e, S.metal)
      }
      continue
    }
    b.box(x, 1.67, 0.617, 2.84, 3.34, 0.18, maroon)
    for (const sign of [-1, 1]) {
      const u = x + sign * 0.42
      b.box(x + sign * 1.14, 2, 0.72, 0.33, 2.26, 0.05, 0x2b302c, S.darkGlass)
      for (const v of [0.85, 2.63]) {
        for (let j = 0; j < 16; j++) {
          const p = (i: number): Vec => [
            u + 0.34 * Math.cos((i * Math.PI) / 8),
            v + 0.34 * Math.sin((i * Math.PI) / 8),
            0.722,
          ]
          beam(b, p(j), p(j + 1), 0.036, 0x87372f)
        }
      }
      b.box(u, 1.76, 0.714, 0.68, 0.82, 0.027, 0x7e332b)
      for (const i of [-1, 1]) b.box(u + i * 0.39, 1.63, 0.721, 0.054, 3.02, 0.07, 0x50221e)
    }
  }
  b.rod([0, 5.95, 0.62], [0.13, 8.19, 2.45], 0.045, 0.018, 0xd8d9ce, S.metal)
  b.box(-3.02, 2.02, 0.61, 0.9, 0.64, 0.12, 0x9b211f)
}

function front(b: Batch, detail: boolean) {
  b.box(0, 7.3, 0.225, 15.4, 14.6, 0.5, 0xf8e7cd, S.brick)
  b.box(0, 15.24, 0.19, 15.32, 0.97, 0.36, 0x332828)
  for (const side of [-1, 1]) {
    for (const x of [7.63, 14.15, 20.94]) {
      const height = x < 10 ? 18.18 : x < 17 ? 15.57 : 10.16
      b.box(x * side, height / 2, 0.041, 0.75, height, 0.39, 0x8c543d)
      b.wall(
        x * side - 0.37,
        0.247,
        x * side + 0.37,
        0.247,
        0,
        height,
        0xf1e0d1,
        S.brick,
        0.32,
        height / 2.3,
      )
    }
    if (!detail) continue
    for (const x of [11.01, 17.57]) {
      windowBay(b, x * side, 0.063, 4.71, 5.13, 7.78, 0.46, 9)
      windowBay(b, x * side, 0.069, 2.62, 0, 3.13, 0.29, 2, 0x493427, 0x2c2720)
      b.wall(
        x * side - 1.24,
        0.08,
        x * side + 1.24,
        0.08,
        0.12,
        3.11,
        0x90a3a6,
        S.cafe,
        0.16,
        0.94,
        0.42,
        0.02,
      )
      b.box(x * side, 1.21, 0.088, 2.56, 0.14, 0.12, 0x6d2f26)
      for (const v of [-1, 1]) b.box(x * side + v * 0.11, 1.29, 0.17, 0.052, 0.58, 0.1, 0x908571, S.metal)
    }
    const x = 20.84 * side
    b.box(x, 9.76, 0.3, 1.9, 1.9, 0.64, stone)
    b.box(x, 10.75, 0.3, 2.04, 0.24, 0.76, ox, S.metal)
    b.rod([19.74 * side, 0, 0.28], [19.74 * side, 10.96, 0.28], 0.076, 0.076, ox, S.metal)
  }
  if (detail) historicEntrance(b)
}

// Rotate fresh vertices in place, keeping all four facades in a single batch.
function elevation(b: Batch, x: number, z: number, theta: number, draw: () => void) {
  const start = b.coords.length
  draw()
  const c = Math.cos(theta),
    s = Math.sin(theta)
  for (let i = start; i < b.coords.length; i += 3) {
    const u = b.coords[i],
      v = b.coords[i + 2],
      nx = b.normals[i],
      nz = b.normals[i + 2]
    b.coords[i] = x + c * u + s * v
    b.coords[i + 2] = z - s * u + c * v
    b.normals[i] = c * nx + s * nz
    b.normals[i + 2] = -s * nx + c * nz
  }
}

function terrace(b: Batch, side: number, detail: boolean) {
  const centre = (side * depth) / 2
  b.wall(
    centre - depth / 2,
    0,
    centre + depth / 2,
    0,
    -0.1,
    10.07,
    0xf3eee5,
    S.brick,
    depth / 2.3,
    10.17 / 2.3,
  )
  b.box(centre, 10.1, 0, depth, 0.41, 0.82, ox, S.metal)
  b.box(centre, 10.36, 0, depth, 0.115, 1.13, enamel, S.metal)
  b.box(centre, 0.023, 2.74, depth, 0.102, 5.48, stone)
  b.floor(
    [[centre - depth / 2, 0, centre + depth / 2, 0, centre + depth / 2, 5.48, centre - depth / 2, 5.48]],
    0.079,
    0xf3eee1,
    S.concrete,
    4,
  )
  const x = side * bay * 0.5
  b.box(x, 10.54, 0.52, 7.6, 1.47, 0.92, stone)
  for (const v of [9.77, 11.33, 11.62]) b.box(x, v, 0.57, 7.83, 0.23, 1.26, ox, S.metal)
  for (const direction of [-1, 1]) {
    const u = x + direction * 3.84
    b.quad([x, 11.7, 1], [u, 11.7, 1], [x, 13.9, 1], [x, 13.9, 1], stone)
    beam(b, [u, 11.68, 1.07], [x, 13.99, 1.07], 0.22, enamel)
    b.quad([u, 11.68, 1.07], [x, 13.99, 1.07], [x, 13.99, -4.1], [u, 11.68, -1], slate, S.metal)
    if (detail) {
      const center = x + direction * 0.71
      for (let i = 0; i < 18; i++) {
        const p = (j: number): Vec => [
          center + 0.46 * Math.cos((j * Math.PI) / 9),
          12.31 + 0.46 * Math.sin((j * Math.PI) / 9),
          1.045,
        ]
        beam(b, p(i), p(i + 1), 0.052, ox)
      }
    }
  }
  for (let i = 0; i <= 16; i++) {
    const u = side * bay * i
    b.box(u, 5, 0.18, 1.31, 10, 0.78, 0x87513b)
    b.wall(u - 0.65, 0.585, u + 0.65, 0.585, 0, 9.6, 0xfcecd1, S.brick, 1.3 / 2.3, 9.6 / 2.3)
    b.box(u, 9.68, 0.29, 1.46, 0.39, 0.88, stone)
    if (i === 16) continue
    const v = u + x
    b.box(v, 11.88, -1.91, 1.05, 0.88, 1.11, 0x7a4e39)
    b.rod([v, 12.23, -1.91], [v, 13.44, -1.91], 0.31, 0.23, 0x573c30, S.metal)
    b.rod([v, 13.42, -1.91], [v, 13.85, -1.91], 0.29, 0.29, iron, S.metal)
    if (!detail) continue
    windowBay(b, v, 0.052, 5.04, 5.05, 8.25, i === 0 ? 1.13 : 0.49, 9)
    windowBay(b, v, 0.049, 3.96, 0.095, 2.83, 0.22, 4, enamel, 0x232724)
    b.wall(
      v - 1.9,
      0.06,
      v + 1.9,
      0.06,
      0.14,
      2.82,
      0x989698,
      i % 3 === 0 ? S.cafe : S.bar,
      0.59,
      0.98,
      i % 2 === 0 ? 0.03 : 0.38,
      0.01,
    )
    if (i > 1) {
      const fabric = i % 3 === 1 ? 0x712c2b : 0x1d4234
      b.quad(
        [v - 2.26, 2.69, 2.02],
        [v + 2.26, 2.69, 2.02],
        [v + 2.26, 3.5, 0.01],
        [v - 2.26, 3.5, 0.01],
        fabric,
        S.paint,
      )
      b.box(v, 2.54, 2.02, 4.52, 0.3, 0.09, fabric, S.paint)
    }
    // Interlaced ironwork above the street-side deck.
    b.box(v, 1.11, 5.48, bay, 0.087, 0.094, ox, S.metal)
    b.box(v, 0.21, 5.48, bay, 0.063, 0.077, ox, S.metal)
    for (let j = 0; j < 8; j++) {
      const p = v - bay * 0.5 + (j * bay) / 8,
        q = p + bay / 8
      if (j % 2 === 0) b.box(p, 0.576, 5.48, 0.082, 1.08, 0.086, enamel, S.metal)
      beam(b, [p, 0.21, 5.48], [q, 1.11, 5.48], 0.023, enamel)
      beam(b, [p, 1.11, 5.48], [q, 0.21, 5.48], 0.023, enamel)
    }
  }
}

function loadingDock(b: Batch, detail: boolean) {
  b.box(0, 14.11, 0.16, 13.66, 1.22, 0.25, enamel)
  b.box(0, 9.94, 0.17, 43.36, 0.48, 0.65, ox, S.metal)
  b.box(0, 4.14, 1.98, 43.93, 0.47, 4.11, 0xb3a891)
  for (let i = -4; i <= 4; i++) {
    const x = 5.19 * i
    b.box(x, 2.02, 3.59, 0.36, 4.04, 0.45, stone)
    b.box(x, 0.46, 3.59, 0.53, 0.92, 0.61, 0xc1872e)
    if (!detail) continue
    b.box(x, 4.45, 4, 0.085, 1.7, 0.085, enamel)
    if (Math.abs(i) < 4) windowBay(b, x, 0.05, 4.05, 5.03, i === 0 ? 6.66 : 8.4, i === 0 ? 2.08 : 0.54, 6)
    if (i % 2 === 0) {
      const w = i === 0 ? 5.39 : 3.55
      b.wall(x - w / 2, 0.076, x + w / 2, 0.076, 0, 3.57, 0x262929, S.darkGlass)
      b.box(x, 3.46, 0.13, w + 0.29, 0.28, 0.27, ox, S.metal)
    }
  }
  b.box(0, 5.35, 4, 43.96, 0.12, 0.1, ox, S.metal)
}

function planters(b: Batch) {
  for (const x of pots) {
    const z = 1.04
    b.rod([x, 0.03, z], [x, 0.73, z], 0.32, 0.51, iron, S.metal, 12)
    b.rod([x, 0.68, z], [x, 0.78, z], 0.54, 0.54, ox, S.metal, 12)
    b.rod([x, 0.74, z], [x, 1.09, z], 0.56, 0.2, 0x46602a, S.turf, 9)
    for (let j = 0; j < 38; j++) {
      const a = j * 2.4,
        r = 0.08 + 0.53 * Math.sqrt(j / 38)
      const u = x + r * Math.cos(a),
        v = z + r * Math.sin(a)
      const y = 1.37 - r * 0.94 + 0.11 * Math.sin(j)
      const color = [0x89132b, 0xb44757, 0x63813a, 0x607525, 0xab272c, 0x426529, 0x9bb949][j % 7]
      b.rod([u, y - 0.17, v], [u + 0.035, y, v + 0.04], 0.047, 0.089, color, S.paint, 4)
      b.rod([u + 0.035, y, v + 0.04], [u, y + 0.061, v], 0.089, 0.013, color, S.paint, 4)
    }
  }
  for (const [i, t] of tables.entries()) {
    const x = 24.47,
      z = -t
    b.box(x, 0.84, z, 1.2, 0.082, 1.24, 0x79513a)
    b.rod([x, 0.09, z], [x, 2.7, z], 0.052, 0.031, iron, S.metal)
    const shade = i === 1 || i === 2 ? 0x79ab40 : 0xba2528
    b.rod([x, 2.19, z], [x, 2.64, z], 1.59, 0.037, shade, S.paint, 8)
    for (let j = 0; j < 8; j++) {
      const edge = (i: number): Vec => [
        x + 1.57 * Math.cos((i * Math.PI) / 4),
        2.19,
        z + 1.57 * Math.sin((i * Math.PI) / 4),
      ]
      b.quad([x, 2.61, z], edge(j), edge(j + 1), edge(j + 1), shade, S.paint)
    }
    for (const side of [-1, 1]) {
      b.box(x + side * 0.93, 0.54, z, 0.47, 0.079, 0.59, 0x79432b)
      b.box(x + side * 1.13, 0.77, z, 0.07, 0.61, 0.59, 0x72442b)
      for (const l of [-1, 1]) b.box(x + side * 0.93, 0.26, z + l * 0.24, 0.38, 0.5, 0.052, iron)
    }
  }
}

// Typeset original lettering and the Canadian flag once for the four facades.
function lettering() {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.textAlign = 'center'
  for (const [i, [bg, fg]] of [
    ['#2d2425', '#ecdcb3'],
    ['#e0dbc8', '#243530'],
    ['#35605a', '#edc66f'],
  ].entries()) {
    const top = i * 122
    ctx.fillStyle = bg
    ctx.fillRect(0, top, 1536, 122)
    ctx.fillStyle = fg
    ctx.strokeStyle = fg
    if (i === 0) {
      ctx.lineWidth = 6
      ctx.strokeRect(7, top + 7, 1522, 108)
    }
    ctx.font = 'bold 93px Georgia,serif'
    ctx.save()
    ctx.translate(768, top + 93)
    const line =
      i === 0 ? '•  Sᵀ.  L A W R E N C E    M A R K E T  •' : 'Sᵀ.   L A W R E N C E    M A R K E T'
    ctx.scale((i === 1 ? 1340 : 1420) / ctx.measureText(line).width, 1)
    ctx.fillText(line, 0, 0)
    ctx.restore()
  }
  ctx.fillStyle = '#f5f0e5'
  ctx.fillRect(0, 372, 280, 140)
  ctx.fillStyle = '#bf1c22'
  ctx.fillRect(0, 372, 70, 140)
  ctx.fillRect(210, 372, 70, 140)
  ctx.fill(
    new Path2D(
      'M140 382 L151 405 164 398 159 432 176 415 177 427 198 424 190 444 198 449 171 470 175 479 144 475 143 498 137 498 136 475 105 479 109 470 81 449 89 444 81 424 103 427 104 415 121 432 116 398 129 405 Z',
    ),
  )
  ctx.fillStyle = '#bf8f49'
  ctx.fillRect(310, 380, 612, 112)
  ctx.fillStyle = '#4c2114'
  ctx.font = 'bold italic 84px Georgia,serif'
  ctx.fillText("Paddington's", 616, 461, 565)
  const b = new Batch()
  const panel = (x: number, y: number, z: number, w: number, h: number, j: number) => {
    b.wall(
      x - w * 0.5,
      z,
      x + w * 0.5,
      z,
      y - h / 2,
      y + h / 2,
      0xffffff,
      0,
      1,
      118 / 512,
      0,
      1 - (j * 122 + 120) / 512,
    )
  }
  panel(0, 15.24, 0.391, 15.3, 0.96, 0)
  elevation(b, 0, -depth, Math.PI, () => panel(0, 14.11, 0.302, 13.64, 1.2, 2))
  for (const i of [-1, 1])
    elevation(b, 21.35 * i, 0, (i * Math.PI) / 2, () => {
      panel(i * bay * 0.5, 10.54, 1, 7.58, 1.41, 1)
      if (i === 1)
        b.wall(
          1.46,
          0.168,
          5.06,
          0.168,
          2.75,
          3.44,
          0xffffff,
          0,
          608 / 1536,
          108 / 512,
          312 / 1536,
          22 / 512,
        )
    })
  const wave = (t: number, j: number): Vec => [
    0.13 + 1.47 * t,
    8.13 - j * 0.84 - 0.57 * t + 0.076 * Math.sin(t * 9),
    2.43 + 0.23 * Math.sin(t * 7),
  ]
  for (let i = 0; i < 12; i++) {
    const t = i / 12,
      u = (i + 1) / 12
    b.quad(
      wave(t, 1),
      wave(u, 1),
      wave(u, 0),
      wave(t, 0),
      0xffffff,
      0,
      276 / 1536 / 12,
      136 / 512,
      (2 + t * 276) / 1536,
      2 / 512,
    )
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const mesh = b.mesh(new MeshStandardMaterial({ map, side: DoubleSide, roughness: 0.85 }))
  mesh.geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      b.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  mesh.name = 'St. Lawrence Market lettering and flag'
  mesh.userData.bake = false
  return mesh
}

export function createMarket(material: Material) {
  const root = new Group()
  const levels = new LOD()
  levels.name = 'St. Lawrence Market South'
  levels.position.set(origin[0], 0, origin[1])
  levels.rotation.y = -angle
  for (const detail of [true, false]) {
    const b = new Batch()
    shell(b, detail)
    front(b, detail)
    elevation(b, 0, -depth, Math.PI, () => loadingDock(b, detail))
    for (const i of [-1, 1]) elevation(b, 21.35 * i, 0, (i * Math.PI) / 2, () => terrace(b, i, detail))
    if (detail) planters(b)
    const group = new Group()
    const mesh = b.mesh(material, true)
    mesh.name = levels.name
    mesh.userData.bake = detail
    group.add(mesh)
    if (detail) {
      const signs = lettering()
      if (signs) group.add(signs)
    }
    levels.addLevel(group, detail ? 0 : 310, 0.12)
  }
  root.add(levels)
  return root
}
