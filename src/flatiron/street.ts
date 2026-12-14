import type { Wall } from './fabric.ts'
import { randomStream } from './materials.ts'

const iron = 0x232329
const brass = 0xaf814c

function rail(w: Wall, a: number, b: number, z: number, ground: number) {
  const count = Math.ceil((b - a) / 0.135)
  for (const v of [ground + 0.15, ground + 0.88]) {
    const steps = Number.isFinite(w.step) ? count : 1
    for (let i = 0; i < steps; i++) {
      w.beam([a + (i * (b - a)) / steps, v, z], [a + ((i + 1) * (b - a)) / steps, v, z], 0.04, iron)
    }
  }
  for (let i = 0; i <= count; i++) {
    const x = a + ((b - a) * i) / count
    w.beam([x, ground, z], [x, ground + 0.975, z], 0.029, iron)
    if (i % 7 === 0) w.beam([x, ground, z], [x, ground + 1.01, z], 0.067, iron)
  }
}

// Wellington has two longer galleries above the portal and a separate
// short escape from the upper window on its west side.
export function wellingtonStairs(w: Wall, door: number) {
  const stair = door - 4.23
  fireStair(w, stair)
  function balcony(a: number, b: number, y: number, z: number) {
    const n = Math.max(1, Math.round((b - a) / 1.084))
    w.block(a, b, y - 0.119, y, z - 0.061, z, iron, 'metal')
    w.beam([a, y + 0.82, z], [b, y + 0.82, z], 0.041, iron)
    for (let j = 1; j <= 9; j++) {
      const d = (z * j) / 10
      w.block(a, b, y - 0.054, y - 0.007, d, d + 0.047, iron, 'metal')
    }
    for (let j = 0; j <= n; j++) {
      const u = a + ((b - a) * j) / n
      w.beam([u, y - 0.08, z], [u, y + 0.817, z], 0.042, iron)
      if (j % 2 === 0 || j === n) {
        w.beam([u, y - 0.723, 0.005], [u, y - 0.087, z - 0.067], 0.063, iron)
        w.beam([u, y - 0.122, 0.003], [u, y - 0.122, z], 0.071, iron)
      }
      if (j === n) break
      for (const s of [-1, 1])
        w.beam([u, y + 0.415 + s * 0.396, z], [u + (b - a) / n, y + 0.415 - s * 0.396, z], 0.023, iron)
    }
  }
  for (const y of [9.99, 13.53]) balcony(stair - 1.016, door + 3.764, y - 0.039, 0.964)
  const foot = door + 2.164
  balcony(foot - 0.395, foot + 0.389, 3.871, 0.817)
  balcony(foot + 2.053, foot + 4.587, 6.084, 0.817)
  for (const z of [0.159, 0.801]) {
    w.beam([foot + 0.387, 3.79, z], [foot + 2.056, 6.012, z], 0.094, iron)
    w.beam([foot + 0.387, 4.69, z], [foot + 2.056, 6.901, z], 0.043, iron)
  }
  for (let i = 1; i <= 10; i++) {
    const x = foot + 0.384 + 0.156 * i,
      y = 3.866 + 0.205 * i
    w.block(x - 0.101, x + 0.101, y - 0.04, y, 0.16, 0.798, iron, 'metal')
  }
  for (const dx of [-0.229, 0.229]) w.beam([foot + dx, 2.312, 0.844], [foot + dx, 4.74, 0.844], 0.044, iron)
  for (let j = 0; j < 9; j++)
    w.beam([foot - 0.229, 2.431 + j * 0.273, 0.844], [foot + 0.229, 2.431 + j * 0.273, 0.844], 0.035, iron)
}

// The iron fire stair returns to the same set of windows on each floor.
export function fireStair(w: Wall, x: number) {
  const levels = [3.85, 6.09, 8.04, 9.99, 11.76, 13.53, 15.58, 17.8]
  const side = (i: number) => x + (i % 2 ? -1.46 : 1.46)
  for (let i = 0; i < levels.length; i++) {
    const y = levels[i],
      u = side(i)
    for (const t of [u - 0.68, u + 0.68]) {
      w.beam([t, y - 1, 0], [t, y - 0.059, 1.32], 0.072, iron)
      w.beam([t, y - 0.13, 0], [t, y - 0.13, 1.35], 0.097, iron)
      w.beam([t, y - 0.04, 1.35], [t, y + 0.89, 1.35], 0.046, iron)
      w.beam([t, y + 0.89, 1.35], [t, y + 0.89, 0], 0.043, iron)
    }
    for (let j = 0; j < 12; j++) {
      const z = 0.09 + 0.107 * j
      w.block(u - 0.73, u + 0.73, y - 0.05, y, z, z + 0.061, iron, 'metal')
    }
    w.block(u - 0.74, u + 0.74, y - 0.106, y + 0.009, 1.33, 1.38, iron, 'metal')
    w.beam([u - 0.68, y + 0.89, 1.35], [u + 0.68, y + 0.89, 1.35], 0.05, iron)
    for (const s of [-1, 1]) {
      w.beam([u - 0.68, y + 0.45 + s * 0.41, 1.35], [u + 0.68, y + 0.45 - s * 0.41, 1.35], 0.029, iron)
      const outer = u + (i % 2 ? -0.68 : 0.68)
      w.beam([outer, y + 0.45 + s * 0.41, 0], [outer, y + 0.45 - s * 0.41, 1.35], 0.029, iron)
    }
    if (!i) continue
    const h = levels[i - 1],
      a = side(i - 1) + (i % 2 ? -0.67 : 0.67),
      b = 2 * x - a
    const z = i % 2 ? 0.18 : 0.743
    for (const edge of [z, z + 0.59]) {
      w.beam([a, h - 0.08, edge], [b, y - 0.08, edge], 0.115, iron)
      w.beam([a, h + 0.89, edge], [b, y + 0.89, edge], 0.047, iron)
      w.beam([x, (h + y) / 2, edge], [x, (h + y) / 2 + 0.88, edge], 0.035, iron)
    }
    const steps = Math.ceil((y - h) / 0.225)
    for (let j = 1; j < steps; j++) {
      const v = h + (j * (y - h)) / steps,
        u = a + (j * (b - a)) / steps
      w.block(u - 0.102, u + 0.102, v - 0.037, v, z, z + 0.59, iron, 'metal')
    }
  }
  for (const u of [x + 1.61, x + 2.14]) {
    w.beam([u, 2.23, 1.415], [u, 4.86, 1.415], 0.046, iron)
    w.beam([u, 4.86, 1.415], [u, 4.86, 0.92], 0.046, iron)
  }
  for (let i = 0; i < 9; i++) {
    const y = 2.27 + i * 0.278
    w.beam([x + 1.61, y, 1.415], [x + 2.14, y, 1.415], 0.046, iron)
  }
}

function sign(w: Wall, x: number) {
  w.beam([x, 3.25, 0], [x, 3.25, 1.69], 0.044, iron)
  w.beam([x, 3.61, 0], [x, 3.25, 1.49], 0.038, iron)
  for (const z of [0.46, 1.42]) w.beam([x, 3.25, z], [x, 3.01, z], 0.038, brass)
  w.block(x - 0.045, x + 0.045, 2.29, 3.01, 0.25, 1.65, brass, 'metal')
  const p = w.point
  for (const s of [-1, 1]) {
    const u = x + 0.048 * s
    w.book.quad(
      p(u, 2.32, 0.95 + 0.66 * s),
      p(u, 2.32, 0.95 - 0.66 * s),
      p(u, 2.98, 0.95 - 0.66 * s),
      p(u, 2.98, 0.95 + 0.66 * s),
      'pub',
      0xffffff,
    )
  }
}

export function patio(w: Wall, turret: Wall) {
  sign(w, w.length - 4.03)
  rail(turret, 0.06, turret.length - 0.07, 0.63, 0)
  rail(w, 1, 13.05, 2.62, 0)
  rail(w, 14.28, 17.91, 2.62, 0)
  const rng = randomStream(1988)
  for (let i = 0; i < 5; i++) {
    const x = 2.43 + 3.44 * i,
      z = 1.34
    const fabric = [0x8f2b27, 0xb23224, 0xe1d6bf, 0xbe3228, 0x962724][i]
    w.turn(
      x,
      z,
      [
        [0, 0.347],
        [0.1, 0.29],
        [0.1, 0.035],
        [2.97, 0.035],
        [3, 0.016],
      ],
      iron,
      'metal',
      8,
    )
    w.turn(
      x,
      z,
      [
        [0.725, 0.57],
        [0.794, 0.57],
        [0.801, 0.025],
      ],
      0x895334,
      'stone',
      12,
    )
    w.turn(
      x,
      z,
      [
        [2.17, 1.27],
        [2.33, 1.27],
        [2.84, 0.134],
        [2.91, 0.02],
      ],
      fabric,
      'stone',
      8,
    )
    w.turn(
      x,
      z,
      [
        [2.83, 0.022],
        [2.31, 1.259],
      ],
      fabric,
      'stone',
      8,
    )
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4
      w.beam([x, 2.67, z], [x + 1.209 * Math.cos(a), 2.29, z + 1.209 * Math.sin(a)], 0.026, iron)
    }
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        const u = x + s * (0.686 + rng() * 0.17),
          d = z + 0.412 * t
        w.block(u - 0.236, u + 0.236, 0.411, 0.464, d - 0.236, d + 0.236, 0x784d30)
        for (const dir of [-1, 1]) {
          const side = d + 0.213 * dir
          w.beam([u - 0.185 * s, 0, side], [u - 0.185 * s, 0.46, side], 0.047, iron)
          w.beam([u + 0.208 * s, 0, side], [u + 0.255 * s, 0.88, side], 0.044, iron)
        }
        for (const h of [0.736, 0.827]) {
          w.block(
            u + 0.245 * s - 0.023,
            u + 0.245 * s + 0.023,
            h,
            h + 0.075,
            d - 0.236,
            d + 0.236,
            0x754531,
          )
        }
      }
    }
    for (let j = 0; j < 3; j++) {
      const u = x + rng() * 0.49 - 0.245
      w.turn(
        u,
        z + 0.35 * rng(),
        [
          [0.801, 0.033],
          [0.925, 0.041],
          [0.928, 0.01],
        ],
        j === 1 ? 0x7a5623 : 0x9a9a85,
        'glass',
        6,
      )
    }
    w.block(x - 0.605, x + 0.605, 0.497, 0.812, 2.36, 2.61, 0x412922)
    for (let j = 0; j < 23; j++) {
      const u = x + (rng() - 0.5) * 1.142,
        h = 0.86 + rng() * 0.158
      const tone = j % 4 === 0 ? (j % 8 ? 0xa62d37 : 0xd75f62) : j % 3 ? 0x455530 : 0x698139
      w.turn(
        u,
        2.46 + rng() * 0.18,
        [
          [0.736, 0.026],
          [h - 0.047, 0.082],
          [h, 0.014],
        ],
        tone,
        'stone',
        4,
      )
    }
  }
}
