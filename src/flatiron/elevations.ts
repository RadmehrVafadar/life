import type { Wall } from './fabric.ts'
import { randomStream } from './materials.ts'

const terra = 0xbc6443
const light = 0xd88b65
const shadow = 0x7c402d
const wood = 0x412821
const trim = 0x5f4437
const copper = 0x5c9986
const metal = 0x24272a
const white = 0xffffff
const twoPi = Math.PI * 2

// Semicircular transom with an inset fanlight, deep return, arch stones
// and a flush brick spandrel, all following the curvature of the facade.
function arch(w: Wall, x: number, y: number, radius: number, top: number, door = false) {
  const steps = door ? 40 : 16
  const p = w.point,
    q = w.book
  const at = (i: number, r: number, z: number) => {
    const theta = (Math.PI * i) / steps
    return p(x + Math.cos(theta) * r, y + Math.sin(theta) * r, z)
  }
  const outside = radius + (door ? 0.58 : 0.23)
  for (let i = 0; i < steps; i++) {
    const j = i + 1
    const ring = (inner: number, outer: number, z: number, c: number) =>
      q.quad(at(i, inner, z), at(i, outer, z), at(j, outer, z), at(j, inner, z), 'stone', c)
    const reveal = (r: number, z0: number, z1: number, c: number) =>
      q.quad(at(i, r, z0), at(i, r, z1), at(j, r, z1), at(j, r, z0), 'stone', c)
    q.quad(
      p(x, y, -0.164),
      at(i, radius, -0.164),
      at(j, radius, -0.164),
      p(x, y, -0.164),
      'glass',
      0x526065,
    )
    ring(radius - 0.075, radius, -0.14, wood)
    reveal(radius, -0.17, 0.035, shadow)
    ring(radius, radius + 0.045, 0.035, light)
    reveal(radius + 0.045, 0.035, 0, terra)
    ring(radius + 0.045, outside, 0, i % 4 === 2 ? 0xc06c49 : terra)
    reveal(outside, 0, 0.07, shadow)
    ring(outside - 0.045, outside + 0.03, 0.07, light)
    reveal(outside + 0.03, 0.07, 0, shadow)
    const a = Math.cos((Math.PI * i) / steps) * outside
    const b = Math.cos((Math.PI * j) / steps) * outside
    q.quad(at(i, outside, 0), p(x + a, top, 0), p(x + b, top, 0), at(j, outside, 0), 'stone', terra)
    if (door) {
      ring(radius + 0.05, radius + 0.16, 0.05, i % 2 ? light : terra)
      ring(radius + 0.16, radius + 0.21, 0.05, shadow)
      ring(radius + 0.21, radius + 0.235, 0.05, light)
    }
  }
  for (const s of [-1, 1]) {
    const edge = x + s * (outside + 0.015)
    w.block(edge - 0.085, edge + 0.085, y - 0.1, y + 0.048, -0.01, 0.12, terra)
    w.turn(
      edge,
      0.09,
      [
        [y - 0.15, 0.01],
        [y - 0.06, 0.084],
        [y + 0.03, 0.034],
      ],
      light,
      'stone',
      6,
    )
  }
  if (door) w.panel(x - outside, x + outside, y, y + outside, 0.09, 'name')
}

function glazed(
  w: Wall,
  x: number,
  r: number,
  bottom: number,
  head: number,
  level: number,
  rand: () => number,
) {
  const left = x - r,
    right = x + r
  // Dark returns and a slightly projecting sill span the depth of the reveal.
  w.block(left - 0.045, left, bottom, head, -0.2, 0, shadow)
  w.block(right, right + 0.045, bottom, head, -0.2, 0, shadow)
  w.block(left, right, head - 0.04, head, -0.2, level === 0 ? 0 : -0.11, wood)
  w.block(left - 0.066, right + 0.066, bottom - 0.088, bottom, -0.22, 0.084, level === 0 ? shadow : light)
  w.panel(left, right, bottom, head, -0.19, 'room', level === 0 ? 0xe8c69e : 0xccd9e7, -0.19, 0.74, 1)
  const transom = head - (level <= 2 ? 0.64 : 1.02)
  const blind = [0xb6aaa0, 0x9d998b, 0xa68868, 0x7d8886][Math.floor(rand() * 4)]
  if (level > 0 && rand() < 0.78) {
    const stop = Math.max(bottom + 0.05, transom + 0.31 - rand() * (level <= 2 ? 2.3 : 0.81))
    w.panel(left, right, stop, head, -0.182, 'sheer', blind, -0.182, 1, 0.6)
    w.panel(left, right, stop, stop + 0.028, -0.18, 'metal', trim)
  }
  for (const u of [left + 0.037, right - 0.037]) {
    w.block(u - 0.037, u + 0.037, bottom, head, -0.2, -0.118, wood)
  }
  for (const v of [bottom + 0.037, transom, head - 0.04]) {
    w.block(left, right, v - 0.041, v + 0.041, -0.2, -0.111, wood)
    w.panel(left, right, v + 0.02, v + 0.042, -0.105, 'metal', trim)
  }
  if (level <= 2 || level === 5) {
    w.block(x - 0.028, x + 0.028, bottom, transom, -0.2, -0.15, wood)
    if (level > 0) {
      w.block(left, right, transom - 0.046, transom + 0.066, -0.106, -0.06, trim)
      w.panel(left, right, transom + 0.045, transom + 0.067, -0.055, 'stone', 0xac9072)
    }
  }
}

function entrance(w: Wall, x: number, r: number) {
  const h = 3.38
  const left = x - r,
    right = x + r
  w.panel(left, right, 0, h, -0.183, 'room', 0xb89e82)
  arch(w, x, h, r, 5.6, true)
  for (const s of [-1, 1]) {
    const u = x + s * (r + 0.29)
    w.block(u - 0.29, u + 0.29, 0, h, -0.26, 0, terra)
    for (const side of [-1, 1]) {
      w.turn(
        u + side * 0.12,
        0.04,
        [
          [0, 0.16],
          [0.7, 0.16],
          [0.78, 0.107],
          [0.85, 0.134],
          [0.94, 0.094],
          [h - 0.46, 0.094],
          [h - 0.44, 0.124],
          [h - 0.4, 0.088],
          [h - 0.13, 0.163],
          [h - 0.08, 0.143],
          [h, 0.166],
        ],
        light,
        'stone',
      )
    }
    const c = x + s * r * 0.5
    w.block(c - r * 0.5, c + r * 0.5, 0, 0.86, -0.2, -0.09, wood)
    w.block(c - 0.38, c + 0.38, 0.16, 0.73, -0.09, -0.05, trim)
    w.block(c - 0.33, c + 0.33, 0.19, 0.69, -0.05, -0.039, wood)
    const handle = x + s * 0.164
    w.beam([handle, 1, -0.035], [handle, 1.52, -0.035], 0.045, 0xd2a663, 'metal', 8)
    for (const v of [1, 1.52]) w.beam([handle, v, -0.19], [handle, v, -0.035], 0.04, 0xd0a45d)
    for (const u of [x + s * (r - 0.063), x + s * 0.036])
      w.block(u - 0.059, u + 0.059, 0, h, -0.26, -0.075, wood)
  }
  for (const v of [0.85, 2.58, h - 0.04]) w.block(left, right, v - 0.069, v + 0.069, -0.21, -0.068, trim)
  // Two intact dark treads, with a paler, worn nosing and a recessed door.
  for (const [y, d, c] of [
    [0.146, 0.484, 0x685950],
    [0.299, 0.173, 0x564b45],
  ]) {
    w.block(left, right, y - 0.153, y, -0.214, d, c)
    w.block(left + 0.02, right - 0.02, y - 0.029, y + 0.003, d - 0.012, d + 0.012, 0x947e69)
  }
  w.block(left - 0.61, right + 0.61, 5.57, 5.69, -0.04, 0.17, light)
  // Gothic ogee moulding rising to a single point over the round doorway.
  for (const s of [-1, 1]) {
    const profile = [
      [1.65, 3.47],
      [1.61, 3.88],
      [1.46, 4.27],
      [1.18, 4.61],
      [0.83, 4.89],
      [0.47, 5.055],
      [0.21, 5.141],
      [0.08, 5.258],
      [0, 5.521],
    ]
    for (let j = 1; j < profile.length; j++) {
      const [a, b] = profile[j - 1],
        [c, d] = profile[j]
      w.beam([x + s * a, b, 0.106], [x + s * c, d, 0.106], 0.107, terra, 'stone', 6)
      w.beam([x + s * a, b + 0.072, 0.104], [x + s * c, d + 0.072, 0.104], 0.037, light, 'stone', 6)
    }
    const u = x + s * 1.366
    w.block(u - 0.291, u + 0.291, h - 0.081, h + 0.01, 0, 0.24, light)
    for (let j = 0; j < 6; j++) {
      const dx = u + (j - 2.5) * 0.084
      w.turn(
        dx,
        0.193,
        [
          [h - 0.34, 0.011],
          [h - 0.129, 0.063],
          [h - 0.09, 0.032],
        ],
        terra,
        'stone',
        5,
      )
    }
    const off = x + s * 1.37
    for (let j = 0; j < 16; j++) {
      const a = (Math.PI * j) / 8,
        b = (Math.PI * (j + 1)) / 8
      w.beam(
        [off + 0.19 * Math.cos(a), 5.13 + 0.19 * Math.sin(a), 0.078],
        [off + 0.19 * Math.cos(b), 5.13 + 0.19 * Math.sin(b), 0.078],
        0.071,
        light,
        'stone',
      )
    }
  }
  w.block(left - 1.304, left - 0.736, 1.263, 1.69, 0, 0.062, 0x8a7350, 'metal')
  w.panel(left - 1.293, left - 0.747, 1.274, 1.679, 0.069, 'plaque')
  // The Wellington pediment has a pair of dark circular openings.
  const p = w.point
  w.panel(x - 1.66, x + 1.66, 5.59, 9.84, 0, 'brick')
  w.book.quad(
    p(x - 1.728, 5.654, 0.038),
    p(x + 1.728, 5.654, 0.038),
    p(x, 8.614, 0.038),
    p(x, 8.614, 0.038),
    'stone',
    0xc47859,
  )
  w.beam([x, 5.59, 0.096], [x, 8.464, 0.096], 0.068, terra, 'stone')
  for (const sign of [-1, 1]) {
    for (const [z, size, color, offset] of [
      [0.034, 0.184, shadow, 0.03],
      [0.137, 0.125, light, 0],
      [0.091, 0.069, terra, -0.248],
    ]) {
      w.beam([x + sign * 1.742, 5.629 + offset, z], [x, 8.644 + offset, z], size, color, 'stone')
    }
    const u = x + sign * 0.644
    const at = (n: number, r: number, z: number) =>
      p(u + Math.cos((n * twoPi) / 24) * r, 6.29 + Math.sin((n * twoPi) / 24) * r, z)
    for (let i = 0; i < 24; i++) {
      for (const [inner, outer, d0, d1, c] of [
        [0, 0.31, 0.051, 0.051, 0x1c1919],
        [0.31, 0.348, 0.051, 0.157, 0x4a2a21],
        [0.348, 0.387, 0.157, 0.136, 0xa95d40],
        [0.387, 0.428, 0.136, 0.155, 0xd18a64],
        [0.428, 0.455, 0.155, 0.047, shadow],
      ]) {
        w.book.quad(
          at(i, inner, d0),
          at(i, outer, d1),
          at(i + 1, outer, d1),
          at(i + 1, inner, d0),
          inner === 0 ? 'glass' : 'stone',
          c,
        )
      }
    }
  }
}

function serviceConnection(w: Wall) {
  // September 2021. A black surface-run service line loops around the
  // western corner over the cellar vents. The two splices have red sleeves.
  const end = w.length
  const line = [
    [-2.114, 1.12, 0.107],
    [-2.166, 1.483, 0.123],
    [-2.073, 1.542, 0.119],
    [-1.58, 1.501, 0.12],
    [-1.105, 1.533, 0.13],
    [-0.442, 1.493, 0.134],
    [-0.281, 1.405, 0.119],
    [-0.186, 1.296, 0.148],
    [-0.127, 0.893, 0.157],
    [-0.055, 0.118, 0.229],
  ]
  for (let i = 1; i < line.length; i++) {
    const [x, y, z] = line[i - 1],
      [u, v, d] = line[i]
    w.beam([end + x, y, z], [end + u, v, d], 0.063, i === 9 ? 0xb67e60 : 0x221d1e, 'metal', 6)
    if (i === 1 || i === 4)
      w.beam(
        [end + x, y, z],
        [end + x + (u - x) * 0.39, y + (v - y) * 0.39, z + (d - z) * 0.39],
        0.071,
        0xb34830,
        'metal',
        6,
      )
  }
  const rand = randomStream(2929)
  for (let j = 0; j < 39; j++) {
    const x = end - 0.55 + 0.418 * rand(),
      y = 0.069 + 1.202 * rand()
    const z = 0.204 - y * 0.138
    w.panel(x, x + 0.008 + rand() * 0.11, y, y + rand() * 0.034, z, 'stone', j % 3 ? 0xb0755c : 0xd0a07f)
  }
}

function crown(w: Wall) {
  const len = w.length
  for (const [y0, y1, d, tone] of [
    [9.31, 9.43, 0.069, shadow],
    [9.43, 9.57, 0.1, terra],
    [9.57, 9.66, 0.198, light],
    [16.49, 16.54, 0.048, shadow],
    [16.64, 16.72, 0.11, light],
    [17.19, 17.28, 0.13, light],
    [17.28, 17.43, 0.071, shadow],
  ])
    w.block(0, len, y0, y1, -0.02, d, tone)
  w.panel(0, len, 16.72, 17.19, 0.086, 'relief')
  const dentils = Math.ceil(len / 0.245)
  for (let i = 0; i < dentils; i++) {
    const u = ((i + 0.5) * len) / dentils
    w.block(u - 0.056, u + 0.056, 16.52, 16.665, 0, 0.082, terra)
    if (i % 3 === 1) {
      w.block(u - 0.082, u + 0.082, 17.24, 17.48, 0, 0.204, terra)
      w.block(u - 0.093, u + 0.093, 17.36, 17.46, 0, 0.213, light)
    }
  }
  w.block(0, len, 17.43, 17.52, -0.012, 0.229, 0x345549, 'verdigris')
  w.block(0, len, 17.52, 17.64, -0.012, 0.201, copper, 'verdigris')
  w.block(0, len, 17.64, 17.7, -0.012, 0.258, 0x91bba1, 'verdigris')
}

export function elevation(w: Wall, side: 'north' | 'south' | 'turret') {
  const rand = randomStream(side === 'north' ? 49 : 1879)
  const round = side === 'turret'
  const north = side === 'north'
  const count = round ? 3 : north ? 13 : 12
  const pitch = w.length / count
  const top = round ? 21.37 : 18.15
  const levels = [
    [-0.04, 1.39, 1.92],
    [2.09, 4.92, 5.92],
    [6.11, 8.88, 9.84],
    [9.94, 12.62, 13.2],
    [13.39, 15.82, 16.49],
    [17.82, 19.84, 21.37],
  ]
  w.panel(0, w.length, -0.15, top, -0.28, 'stone', shadow)
  w.panel(0, w.length, 16.49, 17.82, 0, 'brick', 0xd2b4a6)
  if (!round) w.panel(0, w.length, 17.7, top, 0, 'brick')
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * pitch
    const portal = north && i === 8
    const shaft = side === 'south' && i === count - 2
    if (portal) entrance(w, x + pitch / 2, 1.08)
    if (!round && i % 3 === 0 && i > 0 && !(north && i >= 9)) drainpipe(w, i * pitch, 17.44)
    const r = round ? 0.593 : 0.817
    const left = x - r,
      right = x + r
    for (let j = 0; j < (round ? 6 : 5); j++) {
      const [bottom, head, cap] = levels[j]
      const base = j === 0 ? -0.15 : levels[j - 1][2]
      const cellar = j === 0
      const stone = cellar ? 'stone' : 'brick'
      const tint = cellar ? 0xad573e : white
      const x0 = i * pitch,
        x1 = (i + 1) * pitch
      if (north && (i === 8 || i === 9) && j <= 2) {
        const center = pitch * 9
        w.panel(portal ? x0 : center + 1.66, portal ? center - 1.66 : x1, base, cap, 0, stone, tint)
        continue
      }
      if (shaft) {
        w.panel(x0, x1, base, cap, 0, stone, tint, 0, cellar ? 0.46 : 1, 0.94)
        continue
      }
      w.panel(x0, left, base, cap, 0, stone, tint, 0, cellar ? 0.58 : 1, 0.94)
      w.panel(right, x1, base, cap, 0, stone, tint, 0, cellar ? 0.58 : 1, 0.94)
      if (bottom > base) w.panel(left, right, base, bottom, 0, stone, tint)
      if (cellar) {
        // Battered sandstone foundation. Slope the stone out at ankle height.
        for (const [a, b] of [
          [x0, left],
          [right, x1],
        ]) {
          w.panel(a, b, -0.15, 1.32, 0.182, 'stone', tint, 0.003, 0.43, 0.96)
          w.block(a, b, 0.01, 0.21, 0, 0.186, 0x824430)
          w.block(a, b, 0.34, 0.35, 0.111, 0.143, 0x824430)
        }
        w.block(left - 0.081, left, -0.05, 1.4, -0.17, 0.096, terra)
        w.block(right, right + 0.081, -0.05, 1.4, -0.17, 0.096, terra)
      }
      glazed(w, x, r, bottom, head, j, rand)
      if (north && cellar && i >= 10) {
        const end = i === 10 ? right - 0.03 : x
        w.panel(left + 0.03, right - 0.03, 0, head - 0.11, -0.054, 'metal', 0x292224)
        if (i !== 12)
          for (let k = 0; k < 14; k++)
            w.block(
              left + 0.046,
              end - 0.021,
              0.101 + k * 0.079,
              0.14 + k * 0.079,
              -0.063,
              0.014,
              k % 3 === 0 ? 0x4f4037 : 0x47382f,
              'metal',
            )
        else
          for (const u of [x - 0.39, x + 0.39])
            w.panel(u - 0.333, u + 0.333, 0.131, 0.914, -0.042, 'metal', 0x6d6258)
      }
      const arched = j === 5 || (!round && j === 4 && (north ? i > 0 : i < count - 1))
      if (arched) {
        const spring = j === 5 ? head : 15.2
        arch(w, x, spring, r, cap)
        w.panel(left - 0.23, left, spring, cap, 0.003, 'stone', terra)
        w.panel(right, right + 0.23, spring, cap, 0.003, 'stone', terra)
        if (spring !== head) w.block(left, right, spring - 0.042, spring + 0.041, -0.19, -0.08, trim)
      } else {
        w.panel(left, right, head, cap, 0, stone, tint, 0, 1, 0.91)
        w.block(left, right, head, head + 0.036, -0.203, 0, shadow)
        if (!cellar) w.panel(left - 0.062, right + 0.062, head, head + 0.23, 0.009, 'stone', terra)
      }
    }
    if (round) {
      if (i === 0) w.panel(left, right, 0.22, 0.947, -0.083, 'pub')
      w.turn(
        x,
        0.18,
        [
          [1.42, 0.038],
          [1.48, 0.11],
          [1.53, 0.07],
        ],
        metal,
        'metal',
      )
      w.turn(
        x,
        0.18,
        [
          [1.52, 0.044],
          [1.55, 0.12],
          [1.6, 0.153],
          [1.67, 0.166],
          [1.76, 0.133],
          [1.81, 0.076],
          [1.82, 0.001],
        ],
        white,
        'lamp',
        16,
      )
      const u = i * pitch
      w.block(u - 0.121, u + 0.121, -0.1, 9.37, -0.015, 0.076, tintBrick, 'brick')
      w.block(u - 0.116, u + 0.116, 9.66, 16.64, -0.016, 0.086, tintBrick, 'brick')
      w.block(u - 0.146, u + 0.146, 17.7, 21.37, -0.014, 0.085, tintBrick, 'brick')
      for (const dir of [-1, 1]) {
        const points = [
          [0.965, 19.93],
          [0.839, 20.18],
          [0.61, 20.48],
          [0.24, 20.73],
          [0.064, 20.94],
          [0, 21.23],
        ]
        for (let k = 1; k < points.length; k++) {
          const [a, b] = points[k - 1],
            [c, d] = points[k]
          w.beam([x + dir * a * 0.8, b, 0.13], [x + dir * c * 0.8, d, 0.13], 0.072, light, 'stone')
        }
      }
    }
  }
  if (north) serviceConnection(w)
  crown(w)
}

const tintBrick = 0xfce7d9
function drainpipe(w: Wall, x: number, h: number) {
  w.beam([x, 0.18, 0.16], [x, h, 0.16], 0.09, 0x653f34, 'metal', 7)
  for (let y = 0.5; y < h; y += 2.45) {
    w.block(x - 0.071, x + 0.071, y, y + 0.057, 0, 0.235, 0x664335, 'metal')
  }
}

function peak(w: Wall, x: number, z: number, h: number, scale: number) {
  const shape: [number, number][] = [
    [0, 0.27],
    [0.071, 0.27],
    [0.14, 0.19],
    [0.24, 0.14],
    [0.37, 0.1],
    [0.52, 0.112],
    [0.57, 0.194],
    [0.66, 0.193],
    [0.709, 0.095],
    [0.82, 0.042],
    [0.93, 0.104],
    [1.01, 0.063],
    [1.06, 0.001],
  ]
  w.turn(
    x,
    z,
    shape.map(([y, r]) => [h + y * scale, r * scale]),
    copper,
    'verdigris',
  )
}

export function turret(w: Wall, r: number) {
  // Close the western half of the drum above the start of the mansard.
  w.panel(w.length, twoPi * r, 17.7, 21.37, 0, 'brick')
  const flare: [number, number][] = [
    [21.34, 2.1],
    [21.38, 2.205],
    [21.46, 2.225],
    [21.47, 2.252],
    [21.52, 2.252],
    [21.52, 2.221],
    [21.67, 2.281],
    [21.7, 2.311],
    [21.738, 2.311],
    [21.78, 2.21],
    [21.842, 2.285],
    [21.92, 2.309],
    [21.92, 2.217],
    [26.28, 0.215],
  ]
  w.turn(
    0,
    -r,
    flare.map(([y, radius]) => [y, (radius * r) / 2.1]),
    copper,
    'verdigris',
    48,
  )
  peak(w, 0, -r, 26.26, 1.18)
  for (let i = 0; i < 24; i++) {
    const u = (twoPi * r * i) / 24
    w.beam([u, 21.88, 0.16], [u, 26.31, -r + 0.222], 0.039, 0x497968, 'verdigris')
    w.beam([u, 21.7, 0.186], [u, 21.9, 0.27], 0.029, 0x385445)
  }
}

export function mansard(w: Wall) {
  const pitch = w.length / 4
  const rand = randomStream(1901)
  w.panel(0, w.length, 18.12, 21.33, 0.018, 'slate', 0xafb8bd, -1.13)
  w.block(0, w.length, 18.063, 18.15, -0.024, 0.058, 0x394b49, 'metal')
  w.block(0, w.length, 21.29, 21.42, -1.2, -1.019, 0x436258, 'verdigris')
  for (let i = 0; i < 24; i++) {
    const u = (w.length * i) / 24
    w.beam([u, 18.15, 0.034], [u, 21.32, -1.079], 0.033, 0x414a4d)
  }
  for (let i = 0; i < 4; i++) {
    const x = pitch * (i + 0.5)
    w.block(x - 1.68, x + 1.68, 17.71, 20.18, -1.12, -0.23, terra, 'brick')
    for (const dx of [-1.59, 0, 1.59])
      w.block(x + dx - 0.106, x + dx + 0.106, 17.7, 20.25, -0.275, 0.017, white, 'brick')
    for (const dx of [-0.79, 0.79]) glazed(w, x + dx, 0.677, 17.86, 20.1, 2, rand)
    w.block(x - 1.82, x + 1.82, 20.09, 20.28, -0.94, 0.108, copper, 'verdigris')
    const p = w.point
    w.book.quad(
      p(x - 1.71, 20.28, 0),
      p(x + 1.71, 20.28, 0),
      p(x, 21.93, 0),
      p(x, 21.93, 0),
      'brick',
      white,
    )
    for (const s of [-1, 1]) {
      w.beam([x + s * 1.78, 20.27, 0.081], [x, 21.96, 0.081], 0.164, copper, 'verdigris')
      w.beam([x + s * 1.64, 20.23, 0.076], [x, 21.8, 0.076], 0.055, 0x305544, 'verdigris')
      const a = p(x + s * 1.78, 20.27, 0.081),
        b = p(x, 21.96, 0.081)
      const c = p(x, 21.96, -1.38),
        d = p(x + s * 1.78, 20.27, -1.38)
      if (s > 0) w.book.quad(a, d, c, b, 'verdigris', copper)
      else w.book.quad(a, b, c, d, 'verdigris', copper)
    }
    peak(w, x, 0.055, 21.92, 0.75)
  }
}
