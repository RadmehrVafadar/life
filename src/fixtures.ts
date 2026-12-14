import type { Paving, Point, Road } from './geo.ts'
import { distanceToSegment } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

const iron = 0x302f32,
  aluminium = 0xadaaa1,
  yellow = 0xffae10
const oldTown = (x: number, z: number) => x > -320 && x < 510 && z > -235 && z < 260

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
  ['-28.6,33.9', [146, 3.9, 56]],
  ['-53.2,62', [74, 4.8, -16]],
  ['-43,64.5', [-106, 3.6, 164]],
  ['-32.7,57.5', [146, 4.7, -124]],
  ['-25.8,45.2', [-105, 3.2, 164]],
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
  // Separate pedestrian box with metal rain hood and a luminous raised hand.
  const post = point(x, z, arm, 0.32)
  const hand = (u: number, h: number, v: number): Vec => [
    post[0] + az * u + ax * v,
    h,
    post[1] - ax * u + az * v,
  ]
  const red = phase ? 39 : 34,
    walk = red + 1
  b.box(...hand(0, 2.83, -0.11), 0.445, 0.505, 0.245, 0xc58a23, S.metal, rotate)
  b.box(...hand(0, 2.83, -0.231), 0.372, 0.416, 0.09, 0x514a40, S.metal, rotate)
  for (const side of [-1, 1]) {
    b.box(...hand(0.21 * side, 2.83, 0.121), 0.024, 0.455, 0.205, iron, 0, rotate)
    b.box(...hand(0.215 * side, 2.83, -0.133), 0.023, 0.476, 0.13, 0x645844, S.metal, rotate)
    for (const h of [2.625, 3.036])
      b.box(...hand(0.228 * side, h, -0.12), 0.021, 0.034, 0.044, aluminium, S.metal, rotate)
  }
  for (const h of [2.594, 3.047]) b.box(...hand(0, h, -0.11), 0.47, 0.035, 0.27, 0x3f3f3f, S.metal, rotate)
  for (let i = -3; i <= 3; i++)
    b.box(...hand(i * 0.044, 2.83, -0.28), 0.012, 0.326, 0.008, 0x716552, S.metal, rotate)
  b.rod([x, 2.83, z], hand(0, 2.83, -0.276), 0.057, 0.055, aluminium, S.metal)
  b.box(...hand(0, 2.83, 0.021), 0.428, 0.462, 0.033, 0x1b1817, 0, rotate)
  b.box(...hand(0, 3.07, 0.086), 0.484, 0.032, 0.275, 0x363330, 0, rotate)
  b.box(...hand(0.066, 2.81, 0.042), 0.117, 0.127, 0.017, 0xf35124, red, rotate)
  for (let j = 0; j < 4; j++)
    b.box(
      ...hand(0.016 + 0.033 * j, 2.91 - j * j * 0.002, 0.045),
      0.018,
      0.099,
      0.016,
      0xff4812,
      red,
      rotate,
    )
  b.box(...hand(-0.009, 2.836, 0.046), 0.04, 0.048, 0.017, 0xff4411, red, rotate)
  b.rod(hand(-0.103, 2.942, 0.052), hand(-0.103, 2.942, 0.058), 0.023, 0.001, 0xfbf7eb, walk, 9)
  for (const [a, h, c, t] of [
    [-0.103, 2.91, -0.076, 2.807],
    [-0.076, 2.807, -0.135, 2.708],
    [-0.076, 2.807, -0.031, 2.71],
    [-0.107, 2.89, -0.154, 2.818],
    [-0.091, 2.894, -0.035, 2.851],
  ]) {
    b.rod(hand(a, h, 0.055), hand(c, t, 0.055), 0.014, 0.014, 0xfff6e9, walk, 4)
  }
  b.box(x + ax * 0.14, 1.14, z + az * 0.14, 0.155, 0.265, 0.1, 0xe9aa18, 0, rotate)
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
    const light = kind !== 'signal',
      traffic = kind === 'both' || kind === 'signal'
    const [street, side] = bearing(x, z, local)
    const angle = street + (side * Math.PI) / 2
    const height = traffic ? 7.25 : historic ? 4.36 : kind === 'pedestrian' ? 4.8 : 8.65
    const paint = historic && kind !== 'signal' ? iron : aluminium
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
        if (historic) b.rod([x, 0.927, z], [x, 2.46, z], 0.141, 0.129, 0xa32537, 0, 10)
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
    if (traffic) {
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
