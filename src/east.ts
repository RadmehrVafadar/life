import * as T from 'three'
import { context2D } from './dom.ts'
import { extent, type Point, random } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// Market Square. The model uses the City's nine roof contours directly. Wall
// paths run left to right as seen from the street. Depth points outside.
const hotBase = [
  -30.4, -82.7, -35.7, -80.9, -37.5, -86.7, -67.8, -76.9, -43, 3.5, -36.3, 7, -12.3, -0.8, -9.6, -5.7,
  -13.7, -19, -16.5, -18.1, -30.2, -62.4, -24.7, -64.2,
]
const hotUpper = [
  -35.8, -80.6, -37.7, -86.4, -67.5, -76.8, -42.8, 3.3, -36.3, 6.8, -12.5, -1, -9.8, -5.7, -13.9, -18.7,
  -21.7, -16.1, -24.7, -17.1, -38.5, -62.2, -34.9, -69.3, -27.3, -71.8, -30.5, -82.4,
]
const hotPenthouse = [
  -48.2, -33.7, -41.5, -35.8, -37.8, -23.7, -44.4, -21.5, -37.5, 1.1, -20.8, -4.3, -22.8, -10.8, -27.8,
  -9.1, -36.6, -37.7, -42.5, -35.7, -44.3, -41.6, -33.5, -45.1, -38.7, -61.9, -49.5, -58.4, -51.3, -64.4,
  -57.1, -62.5,
]
const metroBase = [
  69.6, -39.1, 72.7, -44, 52, -113, 39.4, -109.3, 40.5, -105.3, -26.5, -84.1, -20.8, -65.8, -9.6, -69.3,
  -3.1, -47.7, -14.8, -44, -9.4, -26.1, -7.7, -26.6, -2, -8.7, 3.2, -5.9, 10.3, -8.2,
]
const metroMid = [
  10.2, -8.4, 69.4, -39.3, 72.4, -44, 51.8, -112.7, 39.7, -109.1, 40.8, -105.1, -26.2, -83.9, -20.6, -66.1,
  -9.4, -69.6, -2.8, -47.5, -14.5, -43.8, -9.2, -26.4, -7.5, -26.9, -1.8, -8.9, 3.2, -6.1,
]
const metroUpper = [
  -6.9, -25.9, -1.6, -9, 3.2, -6.4, 10.1, -8.6, 69.3, -39.5, 72.2, -44.1, 51.7, -112.4, 40, -109, 41.1,
  -105, -25.9, -83.8, -22.2, -71.6, 32.5, -88.9, 43.6, -52.3,
]
const metroFront = [6, -26.2, 8.2, -22.2, 2.7, -19.3, 6, -12.9, 21.5, -21, 16, -31.5]
const metroRear = [38, -29.5, 48.3, -35, 42.7, -45.5, 32.5, -40.1]
const metroNorth = [
  43.9, -97.8, 34.4, -94.8, 32.2, -90.8, 43.6, -52.8, 46, -48.1, 53.5, -52, 59.2, -41, 66, -44.6, 56.7,
  -75.6, 49.7, -73.5, 47.6, -80.4, 54.6, -82.4, 47.9, -104.8, 42.3, -103.1,
]

const tiers: [number[], number, number][] = [
  [hotBase, 0, 4.4],
  [hotUpper, 4.4, 23.2],
  [hotPenthouse, 23.2, 28.7],
  [metroBase, 0, 4.4],
  [metroMid, 4.4, 11.3],
  [metroUpper, 11.3, 23.2],
  [metroFront, 23.2, 28.7],
  [metroRear, 23.2, 28.7],
  [metroNorth, 23.2, 28.7],
]
const roofs = tiers.map(([ring, , height]) => ({ ...extent(ring), height }))
export function omitEast(x: number, z: number, h: number) {
  if (x < -40 || x > 50 || z < -74 || z > -21 || h > 29) return false
  return roofs.some((r) => h === r.height && Math.abs(x - r.x) < 0.06 && Math.abs(z - r.z) < 0.06)
}

function wall(a: Point, b: Point) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / len,
    dz = (b[1] - a[1]) / len
  const p = (u: number, y: number, d = 0): Vec => [a[0] + dx * u - dz * d, y, a[1] + dz * u + dx * d]
  const xy = (u: number, d = 0): Point => [a[0] + dx * u - dz * d, a[1] + dz * u + dx * d]
  const area = (l: number, r: number, d0: number, d1: number) => [
    ...xy(l, d0),
    ...xy(r, d0),
    ...xy(r, d1),
    ...xy(l, d1),
  ]
  return { len, angle: Math.atan2(dz, dx), p, xy, area }
}
type Wall = ReturnType<typeof wall>
const hot = wall([-36.3, 7], [-12.3, -0.8])
const front = wall([86.7, -5.5], [2.4, 32.8])
// The storefront census and historic address numbers increase to the east,
// in the opposite direction to the local coordinates on the south sidewalk.
const at = (metres: number) => front.len - metres
const dukes = [
  [15.1, 21.4],
  [23.2, 29.5],
]
export const eastFootprints = [
  hotBase,
  metroBase,
  hot.area(0.1, hot.len - 0.1, 0, 3.15),
  ...dukes.map(([w, e]) => front.area(at(e), at(w), 5.8, 7.66)),
  front.area(at(52.2), at(46.5), 0, 2.8),
  front.area(0, front.len, 0, 0.56),
]
const iron = 0x332e29,
  sill = 0x86746a,
  chalk = 0xd7cbb5,
  tan = 0xd9b994
const panes = [0x36434a, 0x4e5c5e, 0x495055, 0x26333a, 0x3d4347, 0x595e60, 0x777977]
const red = 0xa34935
const litRooms = [0x594332, 0x745842, 0x915b31, 0x46525a, 0x55372a, 0x3d3230]

function scene(close: boolean) {
  const b = new Batch(),
    masonry = close ? new Batch() : b
  const letters = new Batch()
  const rand = random(1977)
  const pick = (colors: number[]) => colors[Math.floor(rand() * colors.length)]
  const panel = (
    f: Wall,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    c: number,
    k: number = S.plain,
  ) => {
    b.quad(
      f.p(x - w / 2, y, d),
      f.p(x + w / 2, y, d),
      f.p(x + w / 2, y + h, d),
      f.p(x - w / 2, y + h, d),
      c,
      k,
    )
  }
  const box = (
    f: Wall,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    thickness: number,
    c: number,
    k: number = S.plain,
  ) => {
    b.box(...f.p(x, y + h / 2, d), w, h, thickness, c, k, f.angle)
  }
  const brick = (f: Wall, x: number, y: number, w: number, h: number, d: number, c: number) => {
    const l = x - w / 2,
      r = x + w / 2
    masonry.quad(
      f.p(l, y, d),
      f.p(r, y, d),
      f.p(r, y + h, d),
      f.p(l, y + h, d),
      c,
      S.plain,
      w / 3.52,
      h / 1.92,
      l / 3.52,
      y / 1.92,
    )
    if (y < 0.1) {
      // Darker, weather-stained courses around the pavement and under the shop awnings.
      for (let i = masonry.colors.length - 12; i < masonry.colors.length - 6; i++) masonry.colors[i] *= 0.66
    }
  }
  const label = (
    f: Wall,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    text: string,
    ink = 0xfff2db,
  ) => {
    if (!close) return
    const i = labels.indexOf(text)
    const u = (i % 2) * 0.5,
      v = 1 - (Math.floor(i / 2) + 1) / 16
    letters.quad(
      f.p(x - w / 2, y, d),
      f.p(x + w / 2, y, d),
      f.p(x + w / 2, y + h, d),
      f.p(x - w / 2, y + h, d),
      ink,
      0,
      0.5,
      1 / 16,
      u,
      v,
    )
  }

  // Apartment windows are dark reflecting panes with staggered shades and
  // mullions. Half-height transoms and the projecting zinc skirts repeat
  // through the bay stacks. Keep their silhouettes even in the far mesh.
  function glazing(
    f: Wall,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    n: number,
    detail: boolean,
  ) {
    if (!close) {
      panel(f, x, y, w, h, d, pick(panes), S.darkGlass)
      return
    }
    panel(f, x, y, w, h, d, 0x1c1d1c)
    const colour = pick(panes)
    if (rand() < 0.23) {
      b.quad(
        f.p(x - w / 2 + 0.065, y + 0.06, d + 0.012),
        f.p(x + w / 2 - 0.065, y + 0.06, d + 0.012),
        f.p(x + w / 2 - 0.065, y + h - 0.06, d + 0.012),
        f.p(x - w / 2 + 0.065, y + h - 0.06, d + 0.012),
        pick(litRooms),
        S.towerLight,
        0,
        0,
        0.062,
      )
      // Lower half of a lit room is occluded by furniture and the inside sill.
      for (let i = b.colors.length - 12; i < b.colors.length - 6; i++) b.colors[i] *= 0.19
    } else panel(f, x, y + 0.062, w - 0.13, h - 0.13, d + 0.012, colour, S.darkGlass)
    const width = w / n
    if (detail && rand() < 0.62) {
      const count = rand() > 0.4 ? n : 1
      const height = h * (0.16 + rand() * 0.7)
      panel(
        f,
        x + (w - width * count) / 2,
        y + h - 0.08 - height,
        width * count - 0.16,
        height,
        d + 0.022,
        pick([0x636462, 0x555856, 0x80817b, 0x515356]),
      )
    }
    for (let j = 1; j < n; j++)
      panel(f, x - w / 2 + width * j, y + 0.03, 0.05, h - 0.06, d + 0.034, 0x302c28, S.metal)
    panel(f, x, y + 0.405 * h, w, 0.075, d + 0.043, 0x292726, S.metal)
    if (detail) panel(f, x, y - 0.041, w + 0.135, 0.065, d + 0.045, iron)
  }
  function homes(
    f: Wall,
    bays: number,
    start: number,
    base: number,
    mode: 'hothouse' | 'bow' | 'ordinary' | 'retreat' | 'shop',
  ) {
    const cw = f.len / bays
    for (let i = 0; i < bays; i++) {
      const mid = (i + 0.5) * cw
      const detailed = mode !== 'retreat'
      const wide = mode === 'bow' || (mode === 'hothouse' ? i === 1 : i % 3 === 1 && detailed)
      const depth = wide ? 0.89 : mode === 'shop' ? 0.307 : 0.085
      const projection = cw * (mode === 'bow' ? 0.93 : 0.84)
      if (detailed && close) {
        box(f, i * cw + 0.16, base, 0.285, 23.16 - base, 0.072, 0.178, 0xbe9875)
        brick(f, i * cw + 0.16, base, 0.29, 23.16 - base, 0.17, tan)
      }
      if (wide && close) {
        for (const j of [-1, 1]) {
          const a = mid + (j * projection) / 2
          const wing = wall(f.xy(a, j > 0 ? depth : 0), f.xy(a, j > 0 ? 0 : depth))
          brick(wing, depth / 2, base, depth, 23 - base, 0.003, tan)
          for (let row = 0; row < 6; row++)
            panel(wing, depth / 2, start + row * 3.02, 0.87 * depth, 2.42, 0.035, pick(panes), S.darkGlass)
        }
      }
      for (let row = base > 10 ? 2 : 0; row < 6; row++) {
        const y = start + row * 3.02
        if (wide) {
          if (close) {
            box(f, mid, y - 0.42, projection + 0.09, 0.41, depth / 2, depth + 0.11, 0xbaa386)
            brick(f, mid, y - 0.418, projection + 0.105, 0.398, depth + 0.067, tan)
            box(f, mid, y - 0.078, projection + 0.16, 0.091, depth + 0.043, 0.154, 0x49423a, S.metal)
          }
          glazing(f, mid, y, projection, 2.6, depth, Math.max(4, Math.round(projection / 1.11)), detailed)
        } else {
          const pair = cw > 5.3 && !(mode === 'hothouse' && i === 3)
          for (const off of pair ? [-0.211, 0.211] : [0]) {
            const width = Math.min(2.04, cw * (pair ? 0.268 : 0.47))
            if (close && mode === 'hothouse') {
              const center = mid + off * cw
              box(f, center, y - 0.036, width + 0.31, 0.118, 0.095, 0.271, 0x836956)
              box(f, center, y + 2.48, width + 0.31, 0.15, 0.095, 0.271, 0xad8e6b)
              for (const sign of [-1, 1]) {
                const jamb = center + sign * (width / 2 + 0.044)
                box(f, jamb, y + 0.082, 0.094, 2.4, 0.084, 0.213, 0xbc986f)
              }
            }
            glazing(f, mid + off * cw, y + 0.1, width, 2.38, depth, 2, detailed)
          }
        }
      }
      if (close && wide) box(f, mid, 22.72, projection + 0.25, 0.38, depth / 2, depth + 0.24, sill)
    }
    if (close) {
      box(f, f.len / 2, 22.95, f.len + 0.24, 0.25, 0.16, 0.38, 0xddc9a3)
      box(f, f.len / 2, 22.85, f.len, 0.085, 0.14, 0.31, iron)
      box(f, f.len / 2, 4.43, f.len, 0.13, 0.115, 0.29, sill)
    }
  }
  // Retail panes sit at the back of deep stone portals. A separate open dark
  // transom, muntins, jambs and pulls stay in front of the interior.
  function shop(f: Wall, x: number, w: number, h: number, d: number, kind: number, door: boolean) {
    const l = x - w / 2,
      r = x + w / 2
    panel(f, x, 0.05, w, h, d, 0x302b25)
    if (!close) return
    // The same interior at several adjoining addresses is conspicuous.
    // Crop to a different side of the room and keep closed bays dark.
    const crop = 0.54 + rand() * 0.46
    const left = (1 - crop) * rand()
    const reverse = rand() < 0.46
    b.quad(
      f.p(l + 0.07, 0.32, d + 0.033),
      f.p(r - 0.07, 0.32, d + 0.033),
      f.p(r - 0.07, h - 0.7, d + 0.033),
      f.p(l + 0.07, h - 0.7, d + 0.033),
      kind === S.darkGlass ? 0x212728 : 0x9e968a,
      kind,
      reverse ? -crop : crop,
      0.89,
      reverse ? left + crop : left,
      rand() * 0.11,
    )
    panel(f, x, h - 0.625, w - 0.13, 0.54, d + 0.037, 0x302e28, S.darkGlass)
    const bays = Math.max(2, Math.round(w / 1.1))
    for (let j = 0; j <= bays; j++) {
      const u = l + (w * j) / bays
      panel(f, u, 0.13, 0.072, h - 0.08, d + 0.181, iron, S.metal)
      for (const s of [-1, 1]) {
        const a = u + 0.036 * s
        b.quad(
          f.p(a, 0.13, d + 0.181),
          f.p(a, 0.13, d + 0.033),
          f.p(a, h + 0.05, d + 0.033),
          f.p(a, h + 0.05, d + 0.181),
          iron,
          S.metal,
        )
      }
    }
    for (const y of [0.28, h - 0.665, h]) panel(f, x, y - 0.042, w + 0.05, 0.086, d + 0.152, iron, S.metal)
    for (const a of [l - 0.175, r + 0.175]) box(f, a, 0.035, 0.31, h + 0.02, d + 0.175, 0.375, sill)
    if (door) {
      const mid = x + (bays % 2 ? 0 : w / (bays * 2))
      box(f, mid, 0.08, 0.064, h - 0.74, d + 0.165, 0.15, iron, S.metal)
      for (const s of [-0.1, 0.1]) box(f, mid + s, 0.87, 0.034, 0.44, d + 0.292, 0.036, 0xbcad87, S.metal)
    }
  }
  function buildings() {
    for (const [ring, bottom, top] of tiers) {
      const upper = bottom > 20
      const colour = upper ? red : tan
      b.floor([ring], top, upper ? 0x665753 : 0x867e74, S.concrete)
      for (let i = 0; i < ring.length; i += 2) {
        const j = (i + 2) % ring.length
        const f = wall([ring[i], ring[i + 1]], [ring[j], ring[j + 1]])
        brick(f, f.len / 2, bottom, f.len, top - bottom, 0, colour)
        if (upper && f.len > 4) {
          const n = Math.ceil(f.len / 7)
          for (let k = 0; k < n; k++) {
            glazing(f, ((k + 0.5) * f.len) / n, 24.08, (f.len / n) * 0.77, 3.65, 0.07, 4, false)
          }
          if (close) box(f, 0.23, bottom, 0.55, top - bottom + 0.29, 0.048, 0.46, tan)
        }
        if (ring === hotUpper) {
          if (i === 4) homes(f, 14, 4.94, 4.4, 'ordinary')
          else if (i === 6 || i === 10) homes(f, 1, 4.94, 4.4, 'bow')
          else if (i === 8) homes(f, 4, 4.94, 4.4, 'hothouse')
          else if (f.len > 9) homes(f, Math.max(1, Math.round(f.len / 7)), 4.94, 4.4, 'retreat')
        }
        if (ring === metroUpper) {
          if (i === 2) homes(f, 1, 4.95, 4.4, 'bow')
          else if (i === 4 || i === 6 || i === 0) homes(f, Math.ceil(f.len / 6.2), 4.95, 4.4, 'shop')
          else if (f.len > 10) homes(f, Math.round(f.len / 7), 4.95, 11.3, 'retreat')
        }
        if (ring === hotBase && i === 6) {
          const n = 13
          for (let k = 0; k < n; k++)
            shop(
              f,
              ((k + 0.5) * f.len) / n,
              f.len / n - 0.62,
              3.56,
              0.068,
              k < 11 ? [S.darkGlass, 42, 41, S.darkGlass, 44][k % 5] : 43,
              k % 4 === 0,
            )
        }
        if (ring === hotBase && (i === 8 || i === 12 || i === 14)) {
          shop(f, f.len / 2, f.len - 0.94, 3.61, 0.07, i === 14 ? S.darkGlass : 43, true)
          if (i === 8) {
            box(f, f.len / 2, 3.57, f.len - 0.37, 0.502, 0.44, 0.89, iron)
            label(f, f.len / 2, 3.613, 2.97, 0.386, 0.899, 'HOTHOUSE')
          }
        }
        if (ring === metroBase && (i === 22 || i === 24 || i === 26 || i === 28)) {
          const n = Math.ceil(f.len / 6.19)
          for (let k = 0; k < n; k++)
            shop(
              f,
              ((0.5 + k) * f.len) / n,
              f.len / n - 0.57,
              3.32,
              0.064,
              i === 28 ? [S.darkGlass, 42, 41, S.darkGlass, 41, 42][k % 6] : i === 26 ? 41 : 42,
              k === 1 || i === 24,
            )
          box(f, f.len / 2, 3.38, f.len, 0.77, 0.2, 0.57, 0x36312d)
          if (i === 24) {
            box(f, f.len / 2, 3.32, f.len - 0.46, 0.87, 0.26, 0.6, chalk)
            label(f, f.len / 2, 3.386, 2.98, 0.79, 0.568, 'metro', 0xc42117)
          } else if (i === 26) {
            label(f, f.len / 2, 3.475, 3.82, 0.55, 0.497, 'pharmacy')
          }
        }
      }
    }
  }

  // Layer the flower boxes perpendicularly as well as along their length so
  // the ends still have a silhouette on approach from Church or the market.
  function plants(f: Wall, x: number, y: number, d: number, w: number, h: number, variant: number) {
    const leaf = (q: Wall, u: number, v: number, l: number, t: number, k: number) => {
      letters.quad(
        q.p(u - l / 2, y - t * 0.22, v),
        q.p(u + l / 2, y - t * 0.22, v),
        q.p(u + l / 2, y + t * 0.78, v + 0.04),
        q.p(u - l / 2, y + t * 0.78, v + 0.04),
        0xffffff,
        0,
        0.5,
        0.125,
        (k % 2) * 0.5,
        Math.floor(k / 2) * 0.125,
      )
    }
    leaf(f, x, d, w, h, variant)
    leaf(f, x, d - 0.2, w * 0.94, h * 0.95, (variant + 1) % 4)
    for (const off of [-0.39, 0, 0.39]) {
      const side = wall(f.xy(x + w * off - 0.12, d - 0.35), f.xy(x + w * off + 0.12, d + 0.18))
      leaf(side, 0.26, 0, 0.55, h * (0.86 + rand() * 0.22), variant)
    }
  }

  function furniture(f: Wall, x: number, d: number) {
    const walnut = pick([0x815636, 0x87623c, 0xa87a4f])
    box(f, x, 0.1, 0.082, 0.66, d, 0.082, iron, S.metal)
    box(f, x, 0.765, 0.71, 0.058, d, 0.57, walnut)
    for (const s of [-1, 1]) {
      const u = x + s * 0.56
      for (const z of [-0.18, 0.18])
        b.rod(
          f.p(u - s * 0.12, 0.11, d + z),
          f.p(u + s * 0.19, 0.88, d + z),
          0.019,
          0.017,
          iron,
          S.metal,
          4,
        )
      box(f, u, 0.49, 0.4, 0.045, d, 0.42, walnut)
      for (const y of [0.69, 0.79, 0.89])
        b.quad(
          f.p(u + s * 0.17, y, d - 0.2),
          f.p(u + s * 0.17, y, d + 0.2),
          f.p(u + s * 0.17, y + 0.078, d + 0.2),
          f.p(u + s * 0.17, y + 0.078, d - 0.2),
          walnut,
        )
    }
  }
  function hothouse() {
    const w = hot.len / 4
    const p = hot.p
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * w
      shop(hot, x, w - 0.79, 3.42, 0.065, i === 1 || i === 2 ? 43 : 44, i === 1)
      const l = x - w / 2 + 0.36,
        r = x + w / 2 - 0.36
      b.quad(p(l, 2.98, 2.96), p(r, 2.98, 2.96), p(r, 3.85, 0.18), p(l, 3.85, 0.18), 0xb3a48e)
      panel(hot, x, 2.72, w - 0.71, 0.26, 2.964, 0x342725)
      label(hot, x, 2.726, 1.83, 0.248, 2.98, 'HOTHOUSE')
      if (!close) continue
      box(hot, x, 3.82, w - 0.58, 0.113, 0.16, 0.28, iron)
      for (let j = 0; j < 27; j++) {
        const a = l + ((r - l) * j) / 27
        b.quad(
          p(a, 2.99, 2.96),
          p(a + 0.051, 2.99, 2.96),
          p(a + 0.051, 3.861, 0.18),
          p(a, 3.861, 0.18),
          0xcdbaa3,
        )
      }
      for (const u of [l, r]) {
        b.rod(p(u, 3.86, 0.225), p(u, 2.98, 2.96), 0.045, 0.045, iron, S.metal, 5)
        b.rod(p(u, 3.21, 0.225), p(u, 2.98, 2.96), 0.031, 0.031, iron, S.metal, 5)
      }
      for (const dir of [-1, 0, 1]) {
        const a = x + dir * 1.61
        b.rod(p(a, 3.62, 1.31), p(a, 2.54, 1.31), 0.012, 0.012, iron, S.metal, 4)
        b.rod(p(a, 2.54, 1.31), p(a, 2.29, 1.31), 0.045, 0.16, 0xa22618, S.plain, 8)
        b.rod(p(a, 2.29, 1.31), p(a, 2.26, 1.31), 0.147, 0.024, 0xffb46c, S.lamp, 6)
        furniture(hot, a, 1.61)
      }
      const wood = pick([0x6e4732, 0x77513b, 0x684732])
      for (let j = -1; j <= 1; j++) {
        const a = x + (j * w) / 3
        box(hot, a, 0.22, w / 3 - 0.046, 0.79, 3.016, 0.26, wood)
        box(hot, a - w / 6, 0.095, 0.055, 0.926, 3.014, 0.315, iron)
        plants(hot, a, 1, 3.157, w / 3 + 0.12, 0.55 + rand() * 0.18, j === 0 ? 1 : 0)
        for (let k = 0; k < 6; k++) panel(hot, a, 0.235 + k * 0.13, w / 3 - 0.046, 0.012, 3.155, iron)
      }
    }
    if (!close) return
    for (let i = 1; i <= 4; i++) {
      const mid = i * w - (i === 4 ? 0.42 : 0)
      const atSeam = (s: number, o: number) =>
        p(mid + o * (0.26 + 0.17 * s), 3.84 - 1.21 * s - 0.22 * Math.sin(s * Math.PI), 0.19 + s * 2.84)
      // Narrow orange sun sails between the broad striped shades.
      for (let k = 0; k < 5; k++) {
        const a = k / 5,
          t = (k + 1) / 5
        b.quad(atSeam(t, -1), atSeam(t, 1), atSeam(a, 1), atSeam(a, -1), 0xff923f)
      }
      box(hot, mid, 0.9, 0.545, 0.39, 3, 0.398, 0x71523c)
      b.rod(p(mid, 1.28, 3), p(mid, 2.11, 3), 0.03, 0.02, 0x64442e, 0, 5)
      plants(hot, mid, 1.85, 3.14, 0.81, 0.77, 2)
    }
    for (const u of [0.105, hot.len - 0.105]) {
      box(hot, u, 0.24, 0.16, 0.76, 1.57, 2.87, 0x74503c)
      plants(wall(hot.xy(u, 0), hot.xy(u, 2.92)), 1.53, 1, 0, 2.91, 0.78, 0)
    }
  }

  function arch(
    x: number,
    y: number,
    r: number,
    h: number,
    d: number,
    t: number,
    face: number,
    trim: number,
    n = 10,
  ) {
    const at = (a: number, offset: number, depth: number) =>
      front.p(x - (r + offset) * Math.cos(a), y + (h + offset) * Math.sin(a), depth)
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI) / n,
        end = ((i + 1) * Math.PI) / n
      const p = at(a, 0, d),
        q = at(end, 0, d)
      b.quad(p, front.p(x, y, d), q, q, face)
      b.quad(p, q, at(end, 0, d + 0.115), at(a, 0, d + 0.115), sill)
      b.quad(
        at(a, 0, d + 0.115),
        at(end, 0, d + 0.115),
        at(end, t, d + 0.115),
        at(a, t, d + 0.115),
        i % 2 ? trim : 0xb59773,
      )
    }
  }

  function patios() {
    for (const [west, east] of dukes) {
      const u = at((west + east) / 2)
      const len = east - west
      const side = 7.57
      const plank = (f: Wall, x: number, w: number, d: number) => {
        box(f, x, 0.09, w, 0.812, d, 0.184, 0xcab693)
        for (let j = 0; j < 7; j++) panel(f, x, 0.1 + j * 0.113, w, 0.011, d + 0.095, 0x987e63)
        for (const s of [-1, 1]) {
          box(f, x + s * (w / 2 - 0.08), 0.068, 0.13, 0.856, d, 0.207, 0xbfaa89)
        }
      }
      plank(front, u, len, side)
      for (const dir of [-1, 1]) {
        const end = u + dir * (len / 2 - 0.08)
        const f = wall(front.xy(end, dir === 1 ? 7.62 : 5.87), front.xy(end, dir === 1 ? 5.87 : 7.62))
        plank(f, 0.88, 1.76, 0)
        plants(f, 0.89, 0.87, 0.053, 1.72, 0.5, 3)
      }
      for (let j = 0; j < 3; j++) {
        const a = u + (j - 1) * 2.03
        furniture(front, a, 6.44)
        plants(front, a, 0.9, 7.589, 2.02, 0.48, 3)
        const colors = [0x383357, 0xd7cec6, 0x5a384e]
        panel(front, a, 0.165, 1.91, 0.66, 7.694, colors[j])
        if (j === 1) {
          label(front, a, 0.437, 1.4, 0.352, 7.707, "DUKE'S", iron)
          label(front, a, 0.218, 1.25, 0.166, 7.707, 'REFRESHER', iron)
        } else {
          label(front, a, 0.311, 1.72, 0.32, 7.707, j ? 'DATE NIGHT' : 'BRUNCH')
        }
      }
    }
    for (const a of [47.92, 50.86]) {
      const u = at(a)
      furniture(front, u, 1.6)
      b.rod(front.p(u, 0.08, 1.6), front.p(u, 3.03, 1.6), 0.03, 0.018, iron, S.metal)
      b.rod(front.p(u, 2.41, 1.6), front.p(u, 2.96, 1.6), 1.31, 0.064, 0xb01729, S.plain, 10)
      b.rod(front.p(u, 2.32, 1.6), front.p(u, 2.41, 1.6), 1.31, 1.31, 0x961831, S.plain, 10)
    }
  }

  function dukesFront() {
    const f = front
    // 71 Front's arched entry, two closed bays, then the two-storey pub.
    for (const [i, a] of [3.41, 9.15, 13.82, 29.61].entries()) {
      const x = at(a),
        w = i === 0 ? 5.5 : 3.89
      const c = i === 0 ? 0x302527 : 0x68402e
      panel(f, x, 0.075, w, 5.91, 0.303, c)
      arch(x, 5.98, w / 2, i === 0 ? 2 : 0.7, 0.303, 0.275, c, 0xba7b55, 14)
      for (const side of [-1, 1]) box(f, x + side * (w / 2 + 0.145), 0, 0.224, 5.97, 0.33, 0.21, 0xaa7155)
      if (i !== 2) shop(f, x, i === 0 ? 3.21 : 2.7, 2.89, 0.337, S.darkGlass, true)
      if (i === 0) {
        panel(f, x, 2.93, 3.35, 0.422, 0.403, iron)
        label(f, x, 2.963, 2.54, 0.318, 0.42, '71 FRONT ST E', 0xdbb482)
      }
      if (i === 2) {
        panel(f, x, 1.2, 2, 2.65, 0.317, 0xe6e0d3)
        panel(f, x, 2.586, 2, 1.34, 0.338, 0x3e3735)
        label(f, x - 0.22, 3.14, 1.085, 0.564, 0.348, 'For')
        label(f, x - 0.096, 2.64, 1.46, 0.545, 0.348, 'Lease')
      }
      if (i === 3) label(f, x, 3.91, 1, 0.685, 0.349, '75')
    }
    const left = at(27.5),
      right = at(16.1),
      mid = (left + right) / 2,
      w = right - left
    box(f, mid, 0, w, 0.42, 0.314, 0.37, iron)
    shop(f, mid, w - 0.55, 3.227, 0.311, 43, true)
    glazing(f, mid, 3.432, w - 0.57, 2.7, 0.343, 10, true)
    for (const x of [left + 0.214, right - 0.214]) box(f, x, 0.14, 0.428, 7.854, 0.459, 0.526, chalk)
    box(f, mid, 3.216, w, 0.225, 0.73, 1.09, chalk)
    for (const y of [3.468, 4.385]) box(f, mid, y, w - 0.53, 0.05, 1.126, 0.065, iron, S.metal)
    for (let i = 0; i < 45; i++)
      panel(f, left + 0.32 + (i * (w - 0.64)) / 44, 3.43, 0.033, 0.98, 1.116, iron, S.metal)
    box(f, mid, 6.108, w, 1.93, 0.522, 0.626, chalk)
    for (const y of [6.1, 7.74, 7.874, 8.035]) box(f, mid, y, w + 0.074, 0.096, 0.738, 0.463, 0xaea089)
    label(f, mid, 6.398, 8.8, 1.179, 0.868, "DUKE'S REFRESHER", 0x332b23)
    const blade = right - 2.87
    box(f, blade, 3.883, 0.238, 3.971, 1.396, 1.495, iron)
    for (const dir of [-1, 1]) {
      const sign = wall(
        f.xy(blade + dir * 0.124, dir === 1 ? 2.1 : 0.67),
        f.xy(blade + dir * 0.124, dir === 1 ? 0.67 : 2.1),
      )
      for (const [i, k] of ['B', 'A', 'R'].entries())
        label(sign, 0.715, 6.5 - 1.14 * i, 0.963, 1.18, 0.02, k, 0xe53827)
    }
  }
  function warehouses() {
    const f = front
    // Keep the complex courtyard and rear survey roof. Replace the flush
    // north wall surface on Front and its blind return on Farquhars Lane.
    const side = wall([2.4, 32.8], [7.7, 50.5])
    brick(side, side.len / 2, 0, side.len, 14.59, 0.084, 0xad7458)
    const ends = [0, 31.52, 52.7, 71.16, front.len]
    for (let i = 0; i < 4; i++) {
      const start = ends[i],
        width = ends[i + 1] - start
      const c = at(start + width / 2)
      const top = i === 0 || i === 3 ? 14.62 : 17.63
      const tint = [0xc08969, 0xba9b73, 0x9f553e, 0x955038][i]
      brick(f, c, 0, width, top, 0.245, tint)
      box(f, c, top - 0.23, width + 0.13, 0.238, 0.428, 0.71, iron)
      const n = [6, 8, 6, 6][i],
        step = width / n
      for (let j = 0; j < n; j++) {
        const x = at(start + (j + 0.5) * step)
        if (i === 0) {
          glazing(f, x, 8.72, step - 0.61, 2.96, 0.341, 3, true)
          panel(f, x, 11.67, step - 0.61, 0.96, 0.303, 0x583b2f)
        } else {
          const gold = i === 1
          const h = i === 3 ? 2.98 : 3.66
          const wide = step * (gold ? 0.57 : 0.52)
          for (const base of [5.4, 5.4 + h + 0.79]) {
            glazing(f, x, base, wide, h, 0.361, 2, true)
            if (close) {
              if (gold && base < 6) arch(x, base + h - 0.02, wide / 2, 0.746, 0.363, 0.198, iron, 0x977150)
              box(f, x, base - 0.132, wide + 0.362, 0.143, 0.392, 0.323, 0x987c5e)
              if (!gold) box(f, x, base + h + 0.053, wide + 0.374, 0.159, 0.443, 0.38, chalk)
            }
          }
          if (!close) continue
          if (gold) {
            arch(x, 14.52, wide * 0.578, 0.862, 0.388, 0.334, 0x372f2b, 0xb99d78)
            box(f, x + step / 2 - 0.11, 4.69, 0.277, 10, 0.312, 0.293, 0xb29674)
          } else if (i === 2 && j % 2 === 1) {
            box(f, x, 13.94, 1.83, 2.177, 0.348, 0.823, iron)
            glazing(f, x, 14.03, 1.45, 1.819, 0.781, 2, false)
            const peak = f.p(x, 16.819, 0.844)
            b.quad(f.p(x - 1.02, 16.123, 0.844), f.p(x + 1.02, 16.123, 0.844), peak, peak, chalk)
          }
          const room =
            i === 1
              ? [S.darkGlass, 43, S.darkGlass, 41, 42, 44, 43, S.darkGlass][j]
              : i === 2
                ? [S.darkGlass, 44, 41, S.darkGlass, 42, 43][j]
                : [43, 42, S.darkGlass, 44, 43, S.darkGlass][j]
          shop(f, x, step - 0.51, 3.892, 0.295, room, j % 2 === 0)
          const fascia = gold ? 0x392d24 : 0x342f28
          panel(f, x, 3.916, step - 0.317, 0.789, 0.389, fascia)
        }
      }
      if (i === 1) {
        box(f, c, 14.356, width, 0.206, 0.421, 0.416, sill)
        box(f, c, 16.879, width, 0.386, 0.459, 0.61, iron)
        box(f, c - 2.37, 17.39, 2.07, 1.44, -0.972, 1.8, 0x806143)
      } else if (i === 2) {
        panel(f, c, 13.945, width, 3.428, 0.291, 0x413c3a)
        box(f, c, 13.786, width, 0.247, 0.353, 0.509, chalk)
      }
    }
    if (!close) return
    dukesFront()
    patios()
    for (const [text, x, width, bg, ink] of [
      ['INS', 43.49, 4.77, 0x9c1f2e, 0xfff4e9],
      ['Au Pain Doré', 49.66, 5.824, iron, 0xfff7e6],
      ['KOCHI', 60.2, 3.31, iron, 0xfff1d1],
      ['A&W', 69.39, 2.763, 0xe0d4bf, 0xcb481a],
      ['LCBO', 86.91, 7.161, iron, 0xf2dcc2],
    ] as const) {
      box(f, at(x), 3.722, width, 0.926, 0.453, 0.19, bg)
      label(f, at(x), 3.845, Math.min(width * 0.81, text.length * 0.59), 0.65, 0.573, text, ink)
    }
  }
  buildings()
  hothouse()
  warehouses()
  return { b, masonry, letters }
}

const labels = [
  'HOTHOUSE',
  'metro',
  'pharmacy',
  '71 FRONT ST E',
  'For',
  'Lease',
  '75',
  "DUKE'S",
  'REFRESHER',
  'BRUNCH',
  'DATE NIGHT',
  "DUKE'S REFRESHER",
  'B',
  'A',
  'R',
  'INS',
  'Au Pain Doré',
  'KOCHI',
  'A&W',
  'LCBO',
]

// One small atlas for all painted lettering and the lacework of leaves. Four
// independent pattern cells at the bottom are reserved for the flower boxes.
function signs() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 2048
  const ctx = context2D(canvas)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  for (const [id, word] of labels.entries()) {
    const serif = [
      'HOTHOUSE',
      '71 FRONT ST E',
      'For',
      'Lease',
      '75',
      'Au Pain Doré',
      'INS',
      'LCBO',
    ].includes(word)
    ctx.font = serif ? 'bold 132px Georgia' : '900 128px Arial'
    ctx.save()
    ctx.translate((id % 2) * 512 + 256, 128 * Math.floor(id / 2) + 68)
    ctx.scale(462 / ctx.measureText(word).width, 1)
    ctx.fillText(word, 0, 0)
    ctx.restore()
  }
  const rand = random(4321)
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.translate((i % 2) * 512, 1792 - 256 * Math.floor(i / 2))
    for (let j = 0; j < 540; j++) {
      const x = 42 + rand() * 428,
        y = 94 + rand() * 107 + 20 * Math.sin(x * 0.041)
      ctx.fillStyle = ['#1e2c13', '#394422', '#54612d', '#647234', '#6a823c', '#889e42'][
        Math.floor(rand() * 6)
      ]
      ctx.beginPath()
      ctx.ellipse(x, y, 11 + rand() * 25, 6 + rand() * 7, Math.PI * rand(), 0, 2 * Math.PI)
      ctx.fill()
    }
    const flowers = ['#f067a1', '#e2d6f3', '#df211e', '#ffcd77']
    for (let j = 0; j < 54; j++) {
      const x = 44 + rand() * 425,
        y = 49 + rand() * 97 + 16 * Math.sin(x * 0.041)
      ctx.fillStyle = '#587437'
      ctx.fillRect(x - 1, y, 2, 78)
      for (let k = 0; k < 13; k++) {
        const a = k * 2.399,
          r = 3.5 * Math.sqrt(k)
        ctx.fillStyle = k < 3 ? '#ffbd70' : rand() > 0.32 ? flowers[i] : flowers[i === 3 ? 2 : 0]
        ctx.beginPath()
        ctx.arc(x + r * Math.cos(a), y + r * Math.sin(a), 2.81 + 3.7 * rand(), 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.44,
    roughness: 0.74,
  })
}

function buffBrick() {
  // 220 x 80 mm coursing. Wrap the offset courses at the texture edges so
  // both the colour and bump map stay continuous on 50 m long walls.
  const rand = random(129)
  const data = new Uint8Array(512 * 384 * 4)
  const tone = Array.from({ length: 16 * 24 }, () => 0.86 + 0.14 * rand())
  for (let y = 0; y < 384; y++) {
    const row = y >> 4
    for (let x = 0; x < 512; x++) {
      const col = (x + 16 * (row % 2)) % 512
      const seam = Math.min(col % 32, 31 - (col % 32), y % 16, 15 - (y % 16))
      const t = seam === 0 ? 0.68 : seam === 1 ? 0.8 : tone[row * 16 + (col >> 5)]
      const value = Math.min(255, Math.round(245 * t + 26 * (rand() - 0.5)))
      const offset = 4 * (y * 512 + x)
      data[offset] = value
      data[offset + 1] = value
      data[offset + 2] = value
      data[offset + 3] = 255
    }
  }
  const map = new T.DataTexture(data, 512, 384)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.012,
    roughness: 0.83,
    side: T.DoubleSide,
  })
}

function mapped(batch: Batch, material: T.MeshStandardMaterial, solid: boolean) {
  const mesh = batch.mesh(material, solid)
  mesh.geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      batch.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  mesh.userData.bake = solid
  return mesh
}

export function createEast(material: T.Material) {
  const root = new T.Group(),
    lod = new T.LOD()
  const near = scene(true),
    distant = scene(false)
  const ground = new T.Group()
  const shell = near.b.mesh(material, true)
  shell.userData.bake = true
  const buff = mapped(near.masonry, buffBrick(), true)
  ground.add(shell, buff)
  if (typeof document !== 'undefined') ground.add(mapped(near.letters, signs(), false))
  const far = distant.b.mesh(material, true)
  far.userData.bake = false
  far.visible = false
  lod.addLevel(ground, 0)
  lod.addLevel(far, 237, 0.08)
  root.add(lod)
  return root
}
