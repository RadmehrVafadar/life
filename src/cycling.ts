import { distanceToSegment } from './geo.ts'
import { frame, panel } from './kerb.ts'
import { panels } from './panels.ts'
import { Surface as S, type Batch } from './mesh.ts'

export type Route = [
  number,
  number,
  number,
  number,
  number,
  'buffer' | 'double' | 'single' | 'both' | 'shared',
]
const white = 0xf6f4e8,
  yellow = 0xf2b933
function bikeSignals(b: Batch, signs: Batch) {
  const angle = 1.005
  const p = frame(10, 177.4, angle)
  const black = 0x232528
  b.rod(p(0, 4.47), p(-1.7, 5.22), 0.067, 0.053, 0x8c8f8d, S.metal)
  b.rod(p(-1.7, 5.22), p(-4.1, 5.22), 0.053, 0.045, 0x8c8f8d, S.metal)
  b.box(...p(-2.83, 4.95), 0.65, 0.521, 0.036, 0x9b9b90, S.metal, angle)
  panel(signs, p, panels.bikeSignal, -2.83, 4.95, 0.024, 0.645, 0.513)
  for (const u of [-1.64, -4.04]) {
    b.rod(p(u, 5.2, 0), p(u, 5.44, 0), 0.03, 0.03, black, S.metal)
    b.box(...p(u, 4.914, 0.104), 0.351, 1.015, 0.21, black, 0, angle)
    for (const [lamp, color] of [0xff2715, 0xff981b, 0x20ffad].entries()) {
      const y = 5.235 - lamp * 0.321
      b.rod(p(u, y, 0.206), p(u, y, 0.239), 0.151, 0.151, 0x111214, S.metal, 10)
      b.quad(
        p(u - 0.136, y - 0.136, 0.242),
        p(u + 0.136, y - 0.136, 0.242),
        p(u + 0.136, y + 0.136, 0.242),
        p(u - 0.136, y + 0.136, 0.242),
        color,
        50 + lamp,
      )
      b.box(...p(u, y + 0.143, 0.316), 0.301, 0.016, 0.185, black, S.metal, angle)
    }
  }
}
export function cycleLanes(
  paint: Batch,
  solid: Batch,
  signs: Batch,
  routes: Route[],
  px: number,
  pz: number,
  radius: number,
) {
  for (const [x, z, a, c, half, mode] of routes) {
    if (distanceToSegment(px, pz, x, z, a, c) > radius) continue
    const len = Math.hypot(a - x, c - z),
      angle = Math.atan2(c - z, a - x)
    const p = frame(x, z, angle)
    const dual = mode === 'double',
      shared = mode === 'shared',
      separated = mode === 'buffer' || dual
    const church = mode === 'double' && Math.hypot(x + 2.54, z - 177.11) < 0.25
    const bend = (u: number, v: number) => Math.hypot(u - 39.54, v - 150.55) < 0.3
    const first = bend(x, z) ? 0 : church ? 11 : len > 29 ? 8 : 0.6
    const last = len - (bend(a, c) ? 0 : len > 29 ? 8 : 0.6)
    const outer = Math.max(1.95, half - 0.24)
    const interior = Math.max(0.74, outer - (dual ? 3.07 : 1.72))
    const line = (u: number, d: number, t: number, v: number, w = 0.094, tint = white) => {
      const l = p(u, 0, d),
        r = p(t, 0, v)
      paint.strip(l[0], l[2], r[0], r[2], w, -0.096, tint, S.paint)
    }
    for (const s of dual || mode === 'single' ? [1] : [1, -1]) {
      const edge = s * interior
      if (!shared) line(first, edge, last, edge)
      if (dual) {
        for (let u = first; u < last - 1.3; u += 4.3)
          line(u, edge + 1.53, u + 1.33, edge + 1.53, 0.091, yellow)
        if (len > 32)
          for (const [end, stop] of [
            [0, first],
            [last, len],
          ]) {
            for (let u = end; u < stop - 0.36; u += 0.87)
              for (const offset of [edge - 0.06, outer - 0.18]) line(u, offset, u + 0.37, offset, 0.31)
          }
      }
      if (separated) {
        const aisle = edge - 0.64 * s
        line(first, aisle, last, aisle, 0.134)
        for (let u = first + 0.3; u < last - 0.85; u += 4.5) line(u, aisle, u + 0.6, edge, 0.122)
        for (let j = 0; first + 1 + 2.18 * j < last - 1.1; j++) {
          const u = first + 1 + 2.18 * j
          const v = edge - 0.281 * s
          solid.box(...p(u, -0.065, v), 2.076, 0.119, 0.222, 0xbfbcb2, 0, angle)
          if (j % 7 === 0) {
            solid.rod(p(u, -0.012, v), p(u, 0.79, v), 0.041, 0.034, 0xe7e6de, 0, 5)
            solid.rod(p(u, 0.45, v), p(u, 0.57, v), 0.041, 0.038, 0xe4ae36, 0, 5)
            solid.rod(p(u, 0.625, v), p(u, 0.732, v), 0.04, 0.037, 0x2d3031, 0, 5)
          }
        }
      }
      if (!shared && len > 46 && !church && !bend(x, z)) {
        const r = s === 1 ? first + 5 : last - 5
        const [sx, , sz] = p(r, 0, s * (outer + 0.51))
        const alpha = angle + (s * Math.PI) / 2
        solid.rod([sx, -0.165, sz], [sx, 2.77, sz], 0.038, 0.032, 0x686663, S.metal, 6)
        solid.box(sx, 2.45, sz, 0.44, 0.528, 0.026, 0x979791, S.metal, alpha)
        panel(signs, frame(sx, sz, alpha), panels.bike, 0, 2.45, 0.016, 0.44, 0.528)
      }
      const stamp = (u: number, v: number, dir: number) => {
        // A pavement stencil reads along the direction of travel.
        const mark = (i: number, j: number, m: number, n: number, w = 0.086) =>
          line(u + i * dir, v + j * dir, u + m * dir, v + n * dir, w)
        for (const k of [-1, 1]) {
          for (let i = 0; i < 10; i++) {
            const l = i * 0.2 * Math.PI,
              r = (i + 1) * 0.2 * Math.PI
            mark(
              k * 0.59 + 0.331 * Math.cos(l),
              0.252 + 0.174 * Math.sin(l),
              k * 0.59 + 0.331 * Math.cos(r),
              0.252 + 0.174 * Math.sin(r),
              0.071,
            )
          }
          mark(1.41, 0.36 * k, 1.85, 0, 0.11)
          if (shared) mark(1.92, 0.36 * k, 2.36, 0, 0.11)
        }
        if (!shared) mark(1.04, 0, 1.8, 0, 0.115)
        mark(-0.59, 0.252, -0.233, -0.049)
        mark(-0.59, 0.252, -0.058, 0.252)
        mark(-0.058, 0.252, -0.297, -0.13)
        mark(-0.24, -0.041, 0.356, -0.041)
        mark(-0.058, 0.25, 0.356, -0.04)
        mark(0.59, 0.252, 0.258, -0.249)
        mark(0.257, -0.251, 0.45, -0.232)
        mark(-0.43, -0.14, -0.154, -0.14, 0.099)
      }
      if (church) {
        bikeSignals(solid, signs)
        stamp(2.1, edge + 1.42, 1)
        // Reddish running-bond paving with a narrow granite perimeter.
        for (const [u, w, y, col] of [
          [8.64, 3.13, -0.106, 0xb4a297],
          [8.64, 2.87, -0.102, 0xb57d68],
        ]) {
          paint.quad(
            p(u - w / 2, y, 5.9),
            p(u + w / 2, y, 5.9),
            p(u + w / 2, y, -5.32),
            p(u - w / 2, y, -5.32),
            col,
            S.paver,
            1,
            3,
          )
        }
        line(10.73, edge, 10.73, outer, 0.25)
        line(10.73, edge - 0.66, 10.73, -4.64, 0.377)
        line(first + 1, edge - 0.9, first + 6, edge - 0.66, 0.116)
      }
      if (last - first > 5)
        for (let u = first + 2.3; u < last - 2.1; u += 34) {
          stamp(u, s * (shared ? Math.max(1, half - 1.9) : outer - 0.8), s)
          if (dual) stamp(u, edge + 0.74, -1)
        }
    }
  }
}
