import type { Paving, Point, Road } from './geo.ts'
import { bremnerLamps } from './bremner.ts'
import { distanceToSegment } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

const iron = 0x302f32,
  aluminium = 0xadaaa1,
  yellow = 0xffae10
const oldTown = (x: number, z: number) => x > -320 && x < 510 && z > -235 && z < 260

export const globeHeight = 4.3
export const bremnerGlobe = (x: number, z: number) =>
  x < -910 && z > 730 && bremnerLamps.some(([a, b]) => a === x && b === z)

function globe(b: Batch, x: number, z: number, close: boolean) {
  const steel = 0x3b4141
  const stem = (lo: number, hi: number, r: number, t: number) =>
    b.rod([x, lo, z], [x, hi, z], r, t, steel, S.metal, close ? 10 : 6)
  stem(-0.09, 0.86, 0.157, 0.125)
  stem(0.84, 4.05, 0.089, 0.061)
  if (close) {
    stem(0, 0.072, 0.215, 0.203)
    stem(0.073, 0.102, 0.192, 0.171)
    stem(0.43, 0.46, 0.164, 0.164)
    stem(0.79, 0.85, 0.16, 0.157)
    stem(0.85, 0.94, 0.157, 0.091)
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        dx = Math.cos(a),
        dz = Math.sin(a)
      b.rod(
        [x + 0.156 * dx, 0.11, z + 0.156 * dz],
        [x + 0.136 * dx, 0.82, z + 0.136 * dz],
        0.011,
        0.011,
        steel,
        S.metal,
        4,
      )
    }
  }
  stem(3.85, 4.02, 0.105, 0.129)
  stem(4.02, 4.075, 0.128, 0.189)
  for (let i = -3; i < 3; i++) {
    const a = (i * Math.PI) / 6,
      c = a + Math.PI / 6
    b.rod(
      [x, globeHeight + 0.301 * Math.sin(a), z],
      [x, globeHeight + 0.301 * Math.sin(c), z],
      0.293 * Math.cos(a),
      0.293 * Math.cos(c),
      0xfff2cf,
      S.lamp,
      close ? 12 : 7,
    )
  }
  stem(4.366, 4.398, 0.316, 0.317)
  stem(4.58, 4.62, 0.121, 0.035)
  if (close)
    for (const a of [-0.28, 1.29])
      for (const side of [-1, 1]) {
        const at = (r: number, y: number): Vec => [
          x + side * r * Math.cos(a),
          y,
          z + side * r * Math.sin(a),
        ]
        b.rod(at(0.132, 4.03), at(0.261, 4.174), 0.024, 0.015, steel, S.metal, 5)
        b.rod(at(0.261, 4.174), at(0.317, 4.38), 0.015, 0.016, steel, S.metal, 5)
      }
}

export function alignPoles(poles: Paving['poles']) {
  // On the current island the MAXIMUM / keep-right stack stands on the
  // south kerb. The light and its offline emitter move with the mast.
  const pole = poles.find(([x, z]) => x === -27.2 && z === 26.8)
  if (pole) {
    pole[0] = -25.7
    pole[1] = 32.8
  }
}

export function hasLantern(x: number, z: number, kind: Paving['poles'][number][2]) {
  return kind !== 'signal' && !((x === -28.6 && z === 33.9) || (x === -25.8 && z === 45.2))
}

// Yaw of the signal face, distance along the arm, and arm bearing, in the XZ plane.
// Church meets the two halves of Front at different angles here.
const intersection = new Map<string, number[]>([
  ['-58.1,40.4', [-17, 5.8, -107]],
  ['-62.6,38.4', [74, 4.1, 163]],
  ['-62.9,22.5', [-17, 4.2, 73]],
  ['-60.1,12.9', [73, 4.6, -17]],
  ['-36.7,14.2', [-108, 4.0, 165]],
  ['-45.9,9.3', [72, 2.8, 161]],
  ['-38.5,33.5', [-108, 4.5, -18]],
  ['-53.2,62', [-106, 4.8, -16]],
  ['-43,64.5', [-106, 3.6, 164]],
  ['-32.7,57.5', [146, 4.7, -124]],
])
function point(x: number, z: number, angle: number, dist: number): Point {
  return [x + Math.cos(angle) * dist, z + Math.sin(angle) * dist]
}
function bearing(x: number, z: number, roads: Road[]) {
  let angle = 0,
    min = Infinity,
    side = 1
  for (const [, , w, r] of roads) {
    if (w < 6) continue
    for (let i = 2; i < r.length; i += 2) {
      const a = r[i - 2],
        b = r[i - 1],
        c = r[i],
        d = r[i + 1]
      const dist = distanceToSegment(x, z, a, b, c, d)
      if (dist < min) {
        min = dist
        angle = Math.atan2(d - b, c - a)
        side = (c - a) * (z - b) - (d - b) * (x - a) > 0 ? -1 : 1
      }
    }
  }
  return [angle, side]
}

function lantern(
  b: Batch,
  x: number,
  z: number,
  top: number,
  angle: number,
  hanging: boolean,
  close: boolean,
) {
  const p = (u: number, h: number): Vec => [x + u * Math.cos(angle), h, z + u * Math.sin(angle)]
  const height = hanging ? top - 0.88 : top
  const u = hanging ? 1.52 : 0
  if (hanging) {
    let prev = p(0, top - 0.24)
    for (let j = 1; j <= 7; j++) {
      const t = j / 7
      const next = p(u * t, top - 0.24 + 0.42 * Math.sin(t * 1.9) - 0.135 * Math.sin(t * 5.5))
      b.rod(prev, next, 0.033, 0.035, iron, S.metal, 5)
      prev = next
    }
    b.rod(prev, p(u, height + 0.76), 0.045, 0.036, iron, S.metal)
    b.rod(p(0, top - 0.3), p(1.48, top - 0.08), 0.014, 0.014, iron, S.metal, 4)
  }
  const profile = [
    [-0.13, 0.031],
    [0, 0.091],
    [0.052, 0.149],
    [0.095, 0.139],
    [0.48, 0.16],
    [0.5, 0.225],
    [0.54, 0.23],
    [0.73, 0.082],
    [0.747, 0.092],
    [0.78, 0.07],
    [0.82, 0.039],
    [0.88, 0.006],
  ]
  if (close) {
    for (let i = 1; i < profile.length; i++) {
      const [y, r] = profile[i - 1],
        [ty, tr] = profile[i]
      b.rod(
        p(u, height + y),
        p(u, height + ty),
        r,
        tr,
        i === 4 ? 0xffefd1 : i === 7 ? 0x797976 : iron,
        i === 4 ? S.lamp : S.metal,
        10,
      )
    }
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2 + angle,
        px = x + Math.cos(angle) * u,
        pz = z + Math.sin(angle) * u
      b.rod(
        [px + 0.14 * Math.cos(a), height + 0.095, pz + 0.14 * Math.sin(a)],
        [px + 0.161 * Math.cos(a), height + 0.49, pz + 0.161 * Math.sin(a)],
        0.009,
        0.01,
        iron,
        0,
        3,
      )
    }
  } else {
    b.rod(p(u, height), p(u, height + 0.49), 0.126, 0.16, 0xffefd1, S.lamp)
    b.rod(p(u, height + 0.49), p(u, height + 0.75), 0.229, 0.04, iron)
  }
}

function signal(b: Batch, x: number, z: number, angle: number, dist: number, arm: number, close: boolean) {
  const anchor = point(x, z, arm, dist)
  const along = (u: number, h: number): Vec => [x + Math.cos(arm) * u, h, z + Math.sin(arm) * u]
  const armY = 5.77
  let prev = along(0.06, 4.96)
  for (let j = 1; j <= 4; j++) {
    const u = j / 4,
      next = along(u * dist, 4.96 + 0.81 * (1 - (1 - u) ** 2))
    b.rod(prev, next, 0.088 - j * 0.01, 0.081 - j * 0.01, aluminium, S.metal)
    prev = next
  }
  b.rod(prev, along(dist, armY - 0.19), 0.04, 0.04, iron, S.metal)
  const ax = Math.cos(angle),
    az = Math.sin(angle),
    rotate = angle - Math.PI / 2
  const pos = (u: number, h: number, v: number): Vec => [
    anchor[0] + az * u + ax * v,
    h,
    anchor[1] - ax * u + az * v,
  ]
  const y = 5.03
  b.box(...pos(0, y, -0.05), 0.53, 1.33, 0.077, yellow, 0, rotate)
  b.box(...pos(0, y, -0.14), 0.347, 1.097, 0.235, 0xc48127, S.metal, rotate)
  const phase = Math.abs(Math.cos(angle)) > 0.69
  for (let i = 0; i < 3; i++) {
    const cy = y + 0.365 * (1 - i)
    const color = [0xff2913, 0xff981b, 0x20ffad][i]
    b.rod(pos(0, cy, 0), pos(0, cy, 0.06), 0.172, 0.165, 0x1c1917, 0, close ? 12 : 7)
    b.rod(pos(0, cy, 0.06), pos(0, cy, 0.069), 0.133, 0.002, color, (phase ? 36 : 31) + i, close ? 14 : 8)
    if (close) {
      for (let j = 0; j < 9; j++) {
        const a = (j * Math.PI) / 9,
          c = ((j + 1) * Math.PI) / 9
        const corner = (t: number, v: number) => pos(0.158 * Math.cos(t), cy + 0.158 * Math.sin(t), v)
        b.quad(corner(a, 0.04), corner(c, 0.04), corner(c, 0.27), corner(a, 0.27), 0x302824, S.metal)
        b.quad(corner(a, 0.27), corner(c, 0.27), corner(c, 0.04), corner(a, 0.04), 0x15171a)
      }
    }
  }
  if (!close) return
  pedestrianSignal(b, x, z, angle, arm, 0.369, phase)
}

// The top housing switches between a hand and a walking figure. Its lower
// neighbour is a separately hooded LED timer. Both use the traffic clock.
function pedestrianSignal(
  b: Batch,
  x: number,
  z: number,
  face: number,
  arm: number,
  length: number,
  phase: boolean,
) {
  const ax = Math.cos(face),
    az = Math.sin(face),
    rotation = face - Math.PI / 2
  const [px, pz] = point(x, z, arm, length)
  const p = (u: number, h: number, d: number): Vec => [px + az * u + ax * d, h, pz - ax * u + az * d]
  const mounted = length > 0.5
  const top = mounted ? 3.35 : 3.137
  if (mounted) {
    const [mx, mz] = point(x, z, arm, length * 0.54)
    b.rod([x, top + 0.021, z], [mx, top + 0.164, mz], 0.049, 0.037, aluminium, S.metal)
    b.rod([mx, top + 0.164, mz], p(0, top + 0.245, -0.066), 0.037, 0.031, aluminium, S.metal)
    b.rod(p(0, top + 0.245, -0.066), p(0, top + 0.183, -0.066), 0.049, 0.046, 0x785123, S.metal)
  } else b.rod([x, top - 0.198, z], p(0, top - 0.198, -0.146), 0.049, 0.037, aluminium, S.metal)
  for (let i = 0; i < 2; i++) {
    const y = top - 0.405 * i
    b.box(...p(0, y, -0.087), 0.368, 0.391, 0.179, 0xb97623, S.metal, rotation)
    b.box(...p(0, y, -0.187), 0.314, 0.352, 0.033, 0x514b46, S.metal, rotation)
    b.box(...p(0, y, 0.007), 0.357, 0.376, 0.021, 0x1c1916, 0, rotation)
    b.box(...p(0, y + 0.192, 0.101), 0.393, 0.024, 0.224, 0x383738, S.metal, rotation)
    for (const s of [-1, 1]) {
      const l = p(s * 0.177, y - 0.165, 0.014),
        r = p(s * 0.177, y - 0.145, 0.099)
      const h = p(s * 0.177, y + 0.184, 0.211),
        t = p(s * 0.177, y + 0.184, 0.014)
      b.quad(l, r, h, t, 0x2a2523, S.metal)
      b.quad(r, l, t, h, 0x3a3330, S.metal)
      b.box(...p(s * 0.181, y + 0.055, -0.085), 0.021, 0.043, 0.096, aluminium, S.metal, rotation)
    }
    b.quad(
      p(-0.162, y - 0.166, 0.019),
      p(0.162, y - 0.166, 0.019),
      p(0.162, y + 0.166, 0.019),
      p(-0.162, y + 0.166, 0.019),
      0xffffff,
      (phase ? 39 : 34) + i,
    )
  }
  const post = (y: number, d: number): Vec => [x + ax * d, y, z + az * d]
  b.box(...post(1.127, 0.157), 0.159, 0.272, 0.109, 0xe6a126, 0, rotation)
  b.box(...post(1.129, 0.218), 0.136, 0.245, 0.024, 0x2e2925, S.metal, rotation)
  b.rod(post(1.105, 0.231), post(1.105, 0.253), 0.056, 0.05, 0xbcb6a1, S.metal, 10)
  b.rod(post(1.105, 0.253), post(1.105, 0.262), 0.05, 0, 0x666966, S.metal, 10)
  b.box(...post(1.209, 0.232), 0.044, 0.017, 0.007, 0xff3923, 0, rotation)
}

export function* fixtures(
  paving: Paving,
  roads: Road[],
  px: number,
  pz: number,
  radius: number,
  low = false,
  lamps: number[] = [],
) {
  const b = new Batch()
  const local = roads.filter(
    (r) => Math.abs(r[3][0] - px) < radius + 480 && Math.abs(r[3][1] - pz) < radius + 480,
  )
  for (const [x, z, kind] of paving.poles) {
    const d = Math.hypot(x - px, z - pz)
    if (d > radius) continue
    const close = d < (low ? 35 : 59),
      historic = oldTown(x, z)
    if (bremnerGlobe(x, z)) {
      globe(b, x, z, close)
      lamps.push(x, globeHeight, z)
      yield
      continue
    }
    const island = x === -28.6 && z === 33.9,
      mofer = x === -25.8 && z === 45.2
    const light = hasLantern(x, z, kind),
      traffic = kind === 'both' || kind === 'signal'
    const [street, side] = bearing(x, z, local)
    const angle = street + (side * Math.PI) / 2
    const height = traffic ? 7.25 : historic ? 4.36 : kind === 'pedestrian' ? 4.8 : 8.65
    const paint = historic && kind !== 'signal' && !island && !mofer ? iron : aluminium
    const radiusBase = traffic ? 0.142 : 0.101
    b.rod(
      [x, -0.18, z],
      [x, height, z],
      radiusBase,
      traffic ? 0.087 : 0.057,
      paint,
      S.metal,
      close ? 10 : 5,
    )
    if (close) {
      for (const [h1, h2, r1, r2] of [
        [0, 0.08, 0.245, 0.225],
        [0.08, 0.19, 0.205, 0.188],
        [0.19, 0.76, 0.17, 0.145],
        [0.76, 0.86, 0.145, 0.138],
        [0.86, 0.92, 0.15, radiusBase],
        [1.01, 1.04, radiusBase + 0.012, radiusBase + 0.012],
        [height - 0.11, height + 0.02, 0.106, 0.102],
        [height + 0.02, height + 0.06, 0.1, 0.02],
      ]) {
        b.rod([x, h1, z], [x, h2, z], r1, r2, paint, S.metal, 8)
      }
      if (traffic) {
        for (const h of [3.18, 4.8, 5.02, 5.62, 5.98, 6.46, 6.65])
          b.rod([x, h, z], [x, h + 0.026, z], 0.128, 0.128, aluminium, S.metal, 8)
        if (historic && !mofer) b.rod([x, 0.927, z], [x, 2.46, z], 0.141, 0.129, 0xa32537, 0, 10)
      }
    }
    if (light) {
      if (historic || kind === 'pedestrian') {
        lantern(b, x, z, height - (traffic ? 0.8 : 0), angle, traffic, close)
        const [lx, lz] = point(x, z, angle, traffic ? 1.52 : 0)
        lamps.push(lx, height + 0.29 - (traffic ? 1.68 : 0), lz)
      } else {
        const [tx, tz] = point(x, z, angle, 2.6)
        lamps.push(tx, height + 0.049, tz)
        b.rod([x, height - 0.65, z], [tx, height + 0.13, tz], 0.061, 0.033, aluminium, S.metal, 5)
        b.box(tx, height + 0.13, tz, 0.92, 0.115, 0.34, 0x666568, S.metal, angle)
        b.box(tx, height + 0.067, tz, 0.84, 0.033, 0.31, 0xfff1cc, S.lamp, angle)
      }
    }
    if (x === 10 && z === 177.4) {
      // The two bicycle-specific heads on this arm are part of the cycle track.
      if (close) pedestrianSignal(b, x, z, 2.576, -2.135, 0.42, true)
    } else if (mofer || island) {
      const a = mofer ? -2.156 : 0.985
      pedestrianSignal(b, x, z, a, mofer ? -0.586 : 2.555, 1.703, false)
      if (mofer) b.box(x + 0.08, 3.78, z - 0.23, 0.331, 0.662, 0.252, 0x8c918d, S.metal, -0.586)
    } else if (traffic) {
      const spec = intersection.get(`${x},${z}`)
      const [face, length, arm] = spec
        ? [(spec[0] * Math.PI) / 180, spec[1], (spec[2] * Math.PI) / 180]
        : [street + (side > 0 ? Math.PI : 0), 4.15, angle]
      signal(b, x, z, face, length, arm, close)
    }
    yield
  }
  if (Math.hypot(px + 45, pz - 35) < radius + 50) {
    const spans = [
      [-62.9, 22.5, -58.1, 40.4],
      [-60.1, 12.9, -36.7, 14.2],
      [-38.5, 33.5, -58.1, 40.4],
      [-62.9, 22.5, -38.5, 33.5],
      [-38.5, 33.5, -36.7, 14.2],
      [-62.9, 22.5, -93.8, 47.6],
      [-60.1, 12.9, -56.2, -24.4],
      [-38.5, 33.5, -28.6, 33.9],
      [-32.7, 57.5, -53.2, 62],
    ]
    for (const [x, z, a, c] of spans)
      for (let j = 0; j < 6; j++) {
        const p = (t: number): Vec => [x + (a - x) * t, 6.83 - 1.46 * t * (1 - t), z + (c - z) * t]
        b.rod(p(j / 6), p((j + 1) / 6), 0.014, 0.014, 0x181719, 0, 3)
      }
  }
  return b
}
