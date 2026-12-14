import { type Batch, Surface as S, type Vec } from './mesh.ts'
import { random } from './geo.ts'
import { panels, type Tile } from './panels.ts'

export const metal = 0x8b8a82,
  black = 0x262829
export type Place = [number, number, number]
export type Local = (u: number, y: number, d?: number) => Vec
export function frame(x: number, z: number, a: number): Local {
  const c = Math.cos(a),
    s = Math.sin(a)
  return (u, y, d = 0) => [x + u * c - d * s, y, z + u * s + d * c]
}

export function panel(
  b: Batch,
  p: Local,
  [x, y, w, h]: Tile,
  u: number,
  t: number,
  d: number,
  width: number,
  height: number,
  back = false,
) {
  const r = width * (back ? -1 : 1) * 0.5,
    v = height / 2
  b.quad(
    p(u - r, t - v, d),
    p(u + r, t - v, d),
    p(u + r, t + v, d),
    p(u - r, t + v, d),
    0xffffff,
    0,
    (w - 4) / 2048,
    (h - 4) / 2048,
    (x + 2) / 2048,
    1 - (y + h - 2) / 2048,
  )
}

export function ao(b: Batch, p: Local, w: number, d: number, u = 0, v = 0) {
  b.quad(
    p(u - w * 0.5, 0.007, v + d * 0.5),
    p(u + w * 0.5, 0.007, v + d * 0.5),
    p(u + w * 0.5, 0.007, v - d * 0.5),
    p(u - w * 0.5, 0.007, v - d * 0.5),
    0xffffff,
  )
}

export function hydrant(b: Batch, p: Local, near: boolean) {
  const count = near ? 12 : 7
  const yellow = 0xe7af22,
    scarlet = 0xa13527
  const collar = (h: number, t: number, r: number, s: number, col: number) =>
    b.rod(p(0, h), p(0, t), r, s, col, S.metal, count)
  collar(-0.09, 0.09, 0.169, 0.169, 0x433a32)
  collar(0.09, 0.66, 0.111, 0.125, yellow)
  collar(0.58, 0.65, 0.15, 0.15, yellow)
  collar(0.65, 0.77, 0.153, 0.081, scarlet)
  collar(0.77, 0.82, 0.045, 0.042, 0x854338)
  collar(0.819, 0.823, 0.043, 0, scarlet)
  for (const side of [1, -1]) {
    b.rod(p(0.09 * side, 0.444), p(0.213 * side, 0.444), 0.076, 0.071, yellow, S.metal, count)
    b.rod(p(0.208 * side, 0.444), p(0.23 * side, 0.444), 0.073, 0.009, scarlet, S.metal, count)
    if (near) {
      b.rod(p(0.223 * side, 0.444), p(0.254 * side, 0.444), 0.028, 0.024, 0x6d3832, S.metal, 5)
      b.rod(p(0.206 * side, 0.41, 0.03), p(0.163 * side, 0.251, 0.085), 0.007, 0.009, metal, 0, 3)
      b.rod(p(0.163 * side, 0.251, 0.085), p(0.106 * side, 0.43, 0.08), 0.007, 0.006, metal, 0, 3)
    }
  }
  if (!near) return
  collar(0.09, 0.13, 0.17, 0.119, yellow)
  collar(0.155, 0.19, 0.125, 0.125, 0x958066)
  collar(0.55, 0.58, 0.124, 0.147, 0xb98d24)
  collar(0.65, 0.66, 0.155, 0.155, 0x54382f)
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4
    b.rod(
      p(0.134 * Math.sin(a), 0.649, 0.134 * Math.cos(a)),
      p(0.134 * Math.sin(a), 0.69, 0.134 * Math.cos(a)),
      0.014,
      0.012,
      metal,
      S.metal,
      5,
    )
  }
  b.rod(p(0, 0.34, 0.077), p(0, 0.34, 0.206), 0.102, 0.101, yellow, S.metal, 12)
  b.rod(p(0, 0.34, 0.206), p(0, 0.34, 0.235), 0.099, 0.003, 0x42393b, S.metal, 12)
  b.rod(p(0, 0.34, 0.231), p(0, 0.34, 0.26), 0.029, 0.026, metal, S.metal, 5)
}

// Irregular sack profile with a heavy flattened bottom, stretched folds,
// gathered collar, two short tied tails and different sun-facing facets.
function sack(b: Batch, p: Local, x: number, z: number, h: number, light: boolean, rand: () => number) {
  const sides = 10
  const palette = light
    ? [0x999b97, 0xb0ada6, 0xa9a69e, 0xbdbbb5]
    : [0x1e2023, 0x303031, 0x292c30, 0x25292a]
  const rings: Vec[][] = []
  const lean = rand() * 0.24 - 0.12
  for (const [y, r] of [
    [0.004, 0.27],
    [0.2, 0.415],
    [0.57, 0.368],
    [0.76, 0.245],
    [0.92, 0.052],
    [0.96, 0.077],
    [1.07, 0.048],
  ]) {
    const ring: Vec[] = []
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides + y * 0.37
      const rad = h * r * (0.81 + rand() * 0.28)
      ring.push(
        p(x + Math.sin(a) * rad + lean * y * y, h * y * (1 + rand() * 0.09), z + Math.cos(a) * rad * 0.89),
      )
    }
    const prev = rings.at(-1)
    if (prev)
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        const c = palette[Math.floor(rand() * 4)]
        b.quad(prev[i], prev[j], ring[j], ring[i], c, S.metal)
      }
    rings.push(ring)
  }
  for (const s of [-1, 1])
    b.rod(
      p(x + lean, h * 0.97, z),
      p(x + lean + s * 0.074, h * (1.03 + rand() * 0.12), z + 0.045),
      0.024,
      0.041,
      palette[0],
      S.metal,
      4,
    )
}

export function litter(b: Batch, signs: Batch, shadow: Batch, [x, z, a]: Place, near: boolean) {
  const p = frame(x, z, a),
    rand = random(x * 195 + z)
  // Side profile of the Toronto three-stream bin, including the sprung visor.
  const coal = rand() < 0.25 ? 0x444341 : 0x333235
  b.box(...p(0, 0.084), 0.91, 0.164, 0.452, 0x232224, 0, a)
  b.box(...p(0, 0.477), 1.08, 0.713, 0.54, coal, S.metal, a)
  b.box(...p(0, 0.91), 1.055, 0.224, 0.452, black, S.metal, a)
  const n = near ? 8 : 3
  const arc = (u: number, s: number, t = 0) => p(u, 1.159 - 0.13 * (u / 0.58) ** 2 + t, s)
  for (let j = 0; j < n; j++) {
    const l = -0.58 + (1.16 * j) / n,
      r = l + 1.16 / n
    b.quad(arc(l, 0.322), arc(r, 0.322), arc(r, -0.322), arc(l, -0.322), 0x393638, S.metal)
    for (const s of [-1, 1]) {
      b.quad(
        arc(l * s, s * 0.322, -0.038),
        arc(r * s, s * 0.322, -0.038),
        arc(r * s, s * 0.322),
        arc(l * s, s * 0.322),
        black,
        S.metal,
      )
      b.quad(
        p(l * s, 0.988, s * 0.22),
        p(r * s, 0.988, s * 0.22),
        arc(r * s, s * 0.22, -0.025),
        arc(l * s, s * 0.22, -0.025),
        coal,
        S.metal,
      )
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const u = (i - 1) * 0.315 * s
      b.box(...p(u, 0.909, s * 0.226), 0.287, 0.172, 0.043, 0x141414, 0, a)
      panel(
        signs,
        p,
        [panels.litter, panels.recycling, panels.paper][i],
        u,
        0.913,
        s * 0.249,
        0.257,
        0.15,
        s < 0,
      )
    }
    if (!near) continue
    for (const y of [0.645, 0.514, 0.153])
      b.box(...p(0, y, s * 0.276), 1.06, 0.021, 0.02, 0x202123, S.metal, a)
    for (const u of [-0.17, 0.17]) b.box(...p(u, 0.374, 0.273 * s), 0.012, 0.51, 0.018, black, 0, a)
    b.rod(p(-0.412 * s, 0.588, 0.27 * s), p(-0.412 * s, 0.588, 0.284 * s), 0.029, 0.003, metal, S.metal)
  }
  if (rand() > 0.31 && !(x === -19.86 && z === 40.17)) return
  const side = rand() > 0.5 ? 1 : -1
  if (near) {
    sack(b, p, 0.784 * side, -0.072, 0.55 + rand() * 0.19, false, rand)
    sack(b, p, 1.08 * side, -0.167, 0.46 + rand() * 0.09, rand() > 0.54, rand)
    if (rand() < 0.6) {
      b.box(...p(1.023 * side, 0.08, 0.2), 0.361, 0.158, 0.29, 0xae8855, 0, a)
      b.box(...p(1.023 * side, 0.161, 0.2), 0.36, 0.012, 0.052, 0xddbb84, 0, a)
    } else sack(b, p, 0.81 * side, 0.19, 0.336, false, rand)
    for (let i = 0; i < 5; i++)
      b.box(
        ...p((0.71 + rand() * 0.78) * side, 0.014, 0.33 + rand() * 0.31),
        0.079 + rand() * 0.05,
        0.007,
        0.066,
        rand() < 0.53 ? 0xd3ccc2 : 0x835731,
        0,
        a + rand() * 3,
      )
  } else b.box(...p(0.812 * side, 0.202), 0.417, 0.398, 0.35, black, 0, a)
  ao(shadow, p, 1.38, 1.15, 0.874 * side)
}
export function bench(b: Batch, p: Local, a: number, near: boolean) {
  for (const s of [-0.67, 0.67]) {
    b.box(...p(s, 0.236), 0.094, 0.472, 0.36, 0x49484a, S.metal, a)
    b.rod(p(s, 0.26, 0.16), p(s, 0.812, -0.299), 0.048, 0.042, metal, S.metal)
  }
  const n = near ? 6 : 2
  for (let j = 0; j < n; j++) {
    const t = (j + 0.5) / n
    b.box(...p(0, 0.457, t * 0.49 - 0.246), 1.75, 0.066, 0.47 / n, 0x907254, 0, a)
    b.box(
      ...p(0, 0.565 + t * 0.298, -0.226 - t * 0.079),
      1.75,
      0.28 / n,
      0.043,
      j % 2 ? 0x9c7954 : 0x89653d,
      0,
      a,
    )
  }
  if (near)
    for (const s of [-0.752, 0, 0.752]) {
      b.rod(p(s, 0.437, 0.156), p(s, 0.659, 0.168), 0.02, 0.02, 0xbcbab1, S.metal)
      b.rod(p(s, 0.655, 0.171), p(s, 0.655, -0.246), 0.023, 0.023, metal, S.metal)
    }
}
function wheel(
  b: Batch,
  p: Local,
  x: number,
  h: number,
  z: number,
  r: number,
  thick: number,
  n: number,
  spokes: boolean,
) {
  const rim = (i: number) =>
    p(x + r * Math.cos((Math.PI * 2 * i) / n), h + r * Math.sin((Math.PI * 2 * i) / n), z)
  for (let i = 0; i < n; i++) {
    b.rod(rim(i), rim(i + 1), thick, thick, spokes ? 0x211d1d : metal, S.metal, 4)
    if (spokes && i % 2 === 0) b.rod(rim(i), p(x, h, z), 0.0027, 0.0027, 0xa59c8d, S.metal, 3)
  }
}
export function cycle(b: Batch, p: Local, a: number, x: number, z: number, near: boolean) {
  b.rod(p(0, -0.025), p(0, 0.926), 0.035, 0.034, metal, S.metal, near ? 8 : 4)
  wheel(b, p, 0, 0.59, 0, 0.228, 0.023, near ? 12 : 7, false)
  if (!near) return
  b.rod(p(0, 0.916), p(0, 0.943), 0.041, 0, 0xbdbdb7, S.metal, 7)
  b.rod(p(0, 0), p(0, 0.04), 0.095, 0.034, metal, S.metal, 8)
  const rand = random(x * 479 + z)
  if (rand() > 0.31 && Math.abs(x + 17.36) > 0.01) return
  const d = rand() < 0.5 ? -0.156 : 0.156
  const col = [0xa3452a, 0x284c72, 0x61674d, 0xc1aca3, 0x352d31, 0x09706a][Math.floor(rand() * 6)]
  for (const u of [-0.524, 0.53]) wheel(b, p, u, 0.338, d, 0.319, 0.018, 16, true)
  for (const [u, y, v, h] of [
    [-0.524, 0.34, -0.204, 0.803],
    [-0.524, 0.34, -0.09, 0.3],
    [-0.244, 0.95, -0.09, 0.3],
    [-0.2, 0.793, 0.349, 0.8],
    [-0.09, 0.3, 0.385, 0.715],
    [0.538, 0.337, 0.295, 0.975],
    [0.295, 0.975, 0.394, 1.007],
  ]) {
    b.rod(p(u, y, d), p(v, h, d), 0.016, 0.013, col, S.metal, 5)
  }
  b.box(...p(-0.255, 0.955, d), 0.244, 0.047, 0.144, black, 0, a)
  b.rod(p(0.393, 1.007, d - 0.25), p(0.393, 1.007, d + 0.25), 0.014, 0.014, 0xc7c3b8, S.metal)
  b.rod(p(-0.09, 0.3, d - 0.038), p(-0.09, 0.3, d + 0.038), 0.088, 0.087, 0x423e39, S.metal, 9)
  for (const s of [-1, 1]) {
    b.rod(p(0.388, 1.006, d + s * 0.161), p(0.363, 1.008, d + s * 0.286), 0.018, 0.019, black)
    b.rod(
      p(-0.09, 0.3, d + s * 0.045),
      p(-0.11, 0.3 + s * 0.14, d + s * 0.045),
      0.015,
      0.012,
      metal,
      S.metal,
    )
    b.box(...p(-0.11, 0.3 + s * 0.142, d + s * 0.099), 0.064, 0.026, 0.094, black, 0, a)
  }
  b.rod(p(-0.01, 0.751), p(0.063, 0.797, d), 0.016, 0.014, black)
  if (rand() > 0.62) {
    b.box(...p(-0.522, 0.714, d), 0.384, 0.037, 0.136, black, S.metal, a)
    b.box(...p(-0.57, 0.541, d - 0.125), 0.238, 0.32, 0.163, 0x433730, 0, a)
    b.box(...p(-0.721, 0.716, d), 0.038, 0.048, 0.065, 0xb62c22, 0, a)
  }
}
