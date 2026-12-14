import * as T from 'three'
import { type Point, random } from './geo.ts'
import { frame } from './kerb.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// City of Toronto 2026 massing, 50G_SOUTH_2 building 2963. Each section
// separates the roof projection from the wall behind it. The three survey
// tiers include the glass lobby canopy and should not block the forecourt.
const tiers = [
  [-1064.5, 736.45, 16.2],
  [-1042.9, 715.15, 13.2],
  [-1042.9, 698.5, 7.1],
]
export function omitAquarium(x: number, z: number, h: number) {
  return tiers.some(([u, v, height]) => h === height && Math.hypot(x - u, z - v) < 0.25)
}

const silver = 0xb9c1c4
const white = 0xf1f2ed
const trim = 0x585e60
const navy = 0x0f364a
const landing = 2.78
// [outer eave X,Z, underside and fascia heights, roof ridge X,Z,Y,
// recessed wall X,Z]. The first two spans face the CN Tower plaza.
const shell = [
  [-1091.4, 741.8, 12.17, 13.8, -1090.3, 741.7, 13.96, -1084.2, 737.3],
  [-1076, 758, 14.02, 15.7, -1075.8, 756.9, 15.1, -1067, 753.3],
  [-1060.2, 752.5, 13.18, 16.2, -1061.3, 751.9, 15.6, -1056.9, 750.2],
  [-1050.3, 749.06, 6.13, 11.68, -1050.3, 745.4, 12.4, -1047.4, 747.4],
  [-1048.6, 748.61, 5.69, 11.13, -1048.9, 745.6, 12.4, -1048.4, 744],
  [-1034.15, 744.06, 5.44, 8.49, -1034.4, 740.27, 12.1, -1036, 740.4],
  [-1023.04, 740.94, 5.35, 8.34, -1023.3, 737.8, 11.92, -1023.1, 737],
  [-1010.65, 737.43, 5.77, 8.81, -1011.6, 734.14, 11.61, -1010.8, 736.9],
  [-1001.1, 734.6, 6.93, 9.62, -1002.4, 731.8, 11.5, -1001.9, 733.1],
  [-994.1, 730.4, 8.11, 11.4, -994.9, 730.8, 11.4, -995.5, 728.7],
  [-998.9, 701.1, 7.31, 13.14, -1000.9, 697.1, 13.2, -1000.7, 700],
  [-1006.9, 679.5, 6.52, 12.93, -1007.5, 679.7, 12.6, -1007.1, 679.8],
  [-1019.1, 672.4, 7.7, 12.9, -1019.1, 673.2, 12.6, -1019.2, 672.8],
  [-1038.5, 678.2, 7.8, 12.86, -1039.1, 678.8, 11.52, -1038.6, 678.9],
  [-1075.3, 685.8, 7.8, 11.74, -1074.8, 685.9, 10.9, -1074.8, 686.2],
  [-1081.6, 724, 4.24, 11.7, -1080.7, 723.7, 10.5, -1080.4, 723.3],
  [-1084.8, 728.6, 3.3, 14.2, -1081.9, 732.4, 13.6, -1081.6, 730.7],
].map(([x, z, low, high, rx, rz, ry, a, c]) => ({
  lip: [x, low, z] as Vec,
  cap: [x, high, z] as Vec,
  ridge: [rx, ry, rz] as Vec,
  base: [a, -0.14, c] as Vec,
  ledge: [a, low - 0.096, c] as Vec,
}))
const back = [
  -1075.3, 686.2, -1079.6, 677.8, -1071.3, 675.3, -1074.3, 667, -1066.8, 664.6, -1066.2, 654.1, -1063,
  648.2, -1057.9, 644.3, -1042.1, 641.8, -1009.7, 639, -1005.8, 652.1, -1018.7, 650.3, -1016.5, 657.4,
  -1042.3, 664.9, -1038.3, 678.2, -1038.5, 681.2,
]
const lobby = frame(-1084.2, 737.3, Math.atan2(16, 17.2))
const span = Math.hypot(16, 17.2)
const stairRun = 10.86
const plan = (u: number, d: number): Point => {
  const [x, , z] = lobby(u, 0, d)
  return [x, z]
}
export const aquariumFootprints = [
  shell.flatMap(({ base: [x, , z] }) => [x, z]),
  back,
  [...plan(0, -0.3), ...plan(0, stairRun), ...plan(span, stairRun), ...plan(span, -0.3)],
]

function mix(a: Vec, b: Vec, k: number): Vec {
  return [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1]), a[2] + k * (b[2] - a[2])]
}
type Patch = (u: number, v: number, d?: number) => Vec
function surface(l: Vec, r: Vec, tr: Vec, tl: Vec): Patch {
  const dx = r[0] - l[0],
    dz = r[2] - l[2],
    len = Math.hypot(dx, dz) || 1
  return (u, v, d = 0) => {
    const p = mix(mix(l, r, u), mix(tl, tr, u), v)
    p[0] -= (d * dz) / len
    p[2] += (d * dx) / len
    return p
  }
}
function fill(b: Batch, p: Patch, ink: number, k: number = S.plain) {
  b.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), ink, k)
}
function section(
  b: Batch,
  p: Patch,
  cols: number,
  rows: number,
  metal: boolean,
  raised = false,
  folded = false,
) {
  const seam = metal ? 0x646d74 : 0x77756c
  if (!folded) fill(b, p, seam)
  const palette = metal
    ? [0xe3e8ea, 0xf3f4f1, 0xe9eae6, 0xeff0ed, 0xe5e6e5]
    : [0xd3cfc3, 0xd6d2ca, 0xd0cdc2]
  const rng = random(cols + rows * 0.421)
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      // The roof changes pitch and azimuth at once. Its seam backing
      // follows the individual panels to avoid cutting across the fold.
      if (folded) {
        const x = i / cols,
          x1 = (i + 1) / cols,
          y = j / rows,
          y1 = (j + 1) / rows
        b.quad(p(x, y), p(x1, y), p(x1, y1), p(x, y1), seam)
      }
      const a = (i + 0.0039) / cols,
        c = (i + 0.9961) / cols
      const low = (j + 0.008) / rows,
        high = (j + 0.992) / rows
      const lift = raised && rng() < 0.18
      const tint = lift ? 0xabb2b4 : palette[Math.floor(rng() * palette.length)]
      const d = lift ? 0.103 : 0.021
      b.quad(
        p(a, low, d),
        p(c, low, d),
        p(c, high, 0.021),
        p(a, high, 0.021),
        tint,
        metal ? S.metal : S.plain,
      )
      if (lift) b.quad(p(a, low), p(c, low), p(c, low, d), p(a, low, d), trim, S.metal)
    }
}

// Kinetic metal fish: each stem carries a small fin at a different angle.
// Keep the actual brackets in silhouette even from the end of Bremner.
function shoal(b: Batch, p: Patch, len: number, rows: number) {
  const rng = random(len * 8.31)
  const along = (offset: number, u: number, v: number, d: number) => p(u + offset / len, v, d)
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < Math.floor(len / 1.56); i++) {
      const u = (i + 0.31 + rng() * 0.48) / Math.floor(len / 1.56)
      const v = 0.56 + 0.098 * j + 0.029 * Math.sin(7 * u) + 0.043 * rng()
      const tilt = (rng() - 0.5) * 0.045,
        stem = 0.29 + rng() * 0.31
      const tail = p(u, v, stem)
      const end = along(0.326, u, v + tilt, stem + 0.05)
      const mid = along(0.176, u, v + tilt * 0.54, stem + 0.038)
      b.rod(p(u, v, 0.02), tail, 0.016, 0.012, 0x747879, S.metal, 3)
      b.rod(tail, end, 0.014, 0.013, 0xb1b7bb, S.metal, 3)
      const fin = along(0.253, u, v + tilt + 0.019, stem - 0.03)
      b.quad(
        mid,
        fin,
        end,
        along(0.332, u, v + tilt - 0.018, stem + 0.071),
        i % 3 ? 0x929894 : 0x50565b,
        S.metal,
      )
      b.quad(
        tail,
        along(-0.094, u, v + 0.012, stem),
        along(-0.083, u, v - 0.014, stem + 0.04),
        tail,
        0x919797,
        S.metal,
      )
    }
}

function services(b: Batch, p: Patch) {
  const wall = (
    a: number,
    c: number,
    y: number,
    h: number,
    d: number,
    color: number,
    k: number = S.metal,
  ) => b.quad(p(a, y, d), p(c, y, d), p(c, h, d), p(a, h, d), color, k)
  // A pair of roll-up shutters and their separate person-sized access door.
  for (const u of [0.672, 0.845]) {
    wall(u - 0.074, u + 0.074, 0.012, 0.529, 0.042, 0x57595a)
    for (let j = 0; j < 16; j++)
      wall(
        u - 0.069,
        u + 0.069,
        0.013 + j * 0.031,
        0.042 + j * 0.031,
        0.057,
        j % 4 === 3 ? 0x999a99 : 0xa8abaa,
      )
    wall(u - 0.066, u + 0.066, 0.265, 0.327, 0.076, 0x333e44, S.darkGlass)
    for (const dx of [-0.07, 0.07]) wall(u + dx - 0.005, u + dx + 0.005, 0.012, 0.54, 0.084, trim)
    wall(u - 0.029, u + 0.029, 0.541, 0.552, 0.165, 0xf3dfb9, S.lamp)
  }
  wall(0.411, 0.491, 0.008, 0.326, 0.042, 0xbcbdb8)
  wall(0.415, 0.487, 0.012, 0.319, 0.053, 0xdddcd6)
  wall(0.417, 0.427, 0.129, 0.147, 0.11, trim)
  wall(0.518, 0.566, 0.31, 0.36, 0.037, trim)
  for (let j = 0; j < 6; j++) wall(0.521, 0.562, 0.313 + 0.007 * j, 0.316 + 0.007 * j, 0.049, silver)
}

function body(b: Batch) {
  // The rim folds up at the glazed lobby. The lower wall line is inset
  // almost four metres along the length of the south-facing cladding.
  for (let i = 0; i < shell.length; i++) {
    const a = shell[i],
      c = shell[(i + 1) % shell.length]
    const len = Math.hypot(c.lip[0] - a.lip[0], c.lip[2] - a.lip[2])
    const towerSide = i <= 9 || i === 16
    const wall = surface(a.base, c.base, c.ledge, a.ledge)
    if (i >= 3) {
      section(b, wall, Math.ceil(len / (towerSide ? 2.33 : 5.2)), 2, false)
      if (i === 7 || i === 8 || i === 9) shoal(b, wall, len, i === 9 ? 4 : 3)
      if (i === 9) services(b, wall)
      b.quad(a.ledge, c.ledge, c.lip, a.lip, 0x777d7e, S.metal)
      b.quad(a.base, c.base, mix(c.base, c.ledge, 0.036), mix(a.base, a.ledge, 0.036), 0x595957, S.metal)
    }
    const band = surface(a.lip, c.lip, c.cap, a.cap)
    const rows = Math.max(2, Math.round((a.cap[1] + c.cap[1] - a.lip[1] - c.lip[1]) * 0.59))
    section(b, band, Math.ceil(len / (towerSide ? 2.37 : 5.2)), rows, true, i === 2 || i === 15 || i === 16)
    b.rod(a.lip, c.lip, 0.044, 0.044, trim, S.metal, 4)
    b.rod(a.cap, c.cap, 0.04, 0.04, silver, S.metal, 4)
    const top = surface(a.cap, c.cap, c.ridge, a.ridge)
    if (i >= 3 && i <= 8) section(b, top, Math.ceil(len / 2.27), 4, true, true, true)
    else fill(b, top, 0xe1e5e2, S.metal)
    // Inner membrane slopes down from the flared front canopy toward
    // a flat central bay, with a second set of hips at the east end.
    const center: Vec = [-1041.3, 11.41, 707.7]
    b.quad(a.ridge, c.ridge, center, center, 0xd0d3d0, S.metal)
  }
  b.floor([back], 6.3, 0x97a2a7)
  for (let i = 0, j = back.length - 2; i < back.length; j = i, i += 2) {
    b.wall(back[j], back[j + 1], back[i], back[i + 1], -0.13, 6.31, 0xc1c5c5)
    b.rod([back[j], 6.33, back[j + 1]], [back[i], 6.33, back[i + 1]], 0.095, 0.095, silver, S.metal, 4)
  }
  for (const [x, z, h] of [
    [-1052, 660, 7.1],
    [-1035, 648, 6.93],
    [-1021, 692, 12.88],
  ]) {
    b.box(x, h - 0.844, z, 15.77, 1.69, 7.15, 0x9ba4a6, S.plain, -0.296)
    b.box(x, h, z, 15.98, 0.147, 7.36, silver, S.metal, -0.296)
    const p = frame(x, z, -0.296)
    for (const m of [-5, 0, 5]) {
      b.box(...p(m, h + 0.11), 3.61, 0.153, 3.74, trim, S.metal, -0.296)
      for (let j = -4; j <= 4; j++) {
        const u = p(m + j * 0.379, h + 0.228, -1.77)
        b.rod(u, p(m + j * 0.379, h + 0.228, 1.77), 0.047, 0.047, 0x9ba09c, S.metal, 4)
      }
    }
  }
}
function entry(b: Batch, windows: Batch, labels: Batch) {
  const angle = Math.atan2(16, 17.2)
  const depth = 5.42
  b.box(...lobby(span / 2, 1.34, 2.63), span, 2.88, 5.58, 0xcac7bc, S.plain, angle)
  b.box(...lobby(span / 2, landing - 0.058, 2.63), span + 0.086, 0.123, 5.58, 0xc7c5bb, S.plain, angle)
  // The broad seventeen-step approach and the stainless rails fan out
  // in front of the two glazed door banks.
  for (let i = 0; i < 17; i++) {
    const d = depth + 0.32 * i,
      y = landing * (1 - i / 17)
    b.box(
      ...lobby(span / 2, y * 0.5 - 0.025, d + 0.16),
      span,
      y + 0.05,
      0.32,
      i % 2 ? 0xc2c1bb : 0xbdbdb7,
      S.plain,
      angle,
    )
    const v = d + 0.324
    b.quad(lobby(0, y - 0.046, v), lobby(span, y - 0.046, v), lobby(span, y, v), lobby(0, y, v), 0xe1dfd6)
  }
  for (const u of [0.095, span * 0.26, span * 0.5, span * 0.74, span - 0.095]) {
    const rail = (i: number, t: number) => lobby(u, landing * (1 - i / 17) + t, depth + 0.32 * i)
    for (const i of [0, 5, 11, 16]) b.rod(rail(i, -0.13), rail(i, 0.962), 0.036, 0.036, silver, S.metal, 6)
    for (const h of [0.54, 0.962]) {
      b.rod(rail(0, h), rail(16, h), 0.034, 0.034, silver, S.metal, 6)
      b.rod(rail(16, h), lobby(u, landing / 17 + h, stairRun + 0.19), 0.035, 0.035, silver, S.metal, 5)
    }
  }
  const tops: Vec[] = [
    [-1086.9, 11.6, 738],
    [-1070.1, 13.5, 754.3],
    [-1056.6, 12.2, 750.2],
    [-1047.4, 5.7, 747.4],
  ]
  for (let i = 0; i < 3; i++) {
    const a = shell[i],
      c = shell[i + 1]
    const l = tops[i],
      r = tops[i + 1]
    const foot = (v: Vec): Vec => [v[0], landing, v[2]]
    const panes = surface(foot(a.base), foot(c.base), r, l)
    const width = [15, 7, 6][i]
    const soffit = surface(l, r, c.lip, a.lip)
    fill(b, soffit, 0x868b8b, S.metal)
    for (let u = 0; u <= width; u++) {
      const k = u / width
      b.rod(soffit(k, 0), soffit(k, 1), 0.024, 0.024, 0x686d6e, S.metal, 4)
      b.rod(panes(k, 0), panes(k, 1), 0.041, 0.041, 0xb7c9cd, S.metal, 5)
      if (u % 3 === 1) {
        const pt = soffit(k, 0.65)
        b.rod([pt[0], pt[1] - 0.084, pt[2]], pt, 0.098, 0.095, 0xf9eacd, S.lamp, 5)
      }
    }
    for (const y of [0, 0.333, 0.666, 1])
      b.rod(panes(0, y), panes(1, y), 0.057, 0.057, 0xafc3c6, S.metal, 6)
    // The internal gallery sits behind inclined clear glass. At night
    // glowing top panels outline the blue and teal lobby.
    for (let j = 0; j < width; j++) {
      const d = -2.58
      const s = j / width,
        t = (j + 1) / width
      b.quad(
        panes(s, 0, d),
        panes(t, 0, d),
        panes(t, 1, d),
        panes(s, 1, d),
        [0x31657c, 0x2d7189, 0x397980, 0x388787, 0x317588][(j + i) % 5],
        S.letterLight,
      )
      b.rod(panes(s, 0, d), panes(s, 1, d), 0.095, 0.095, 0x356579, S.metal, 5)
      if (j % 3 === 1)
        b.rod(panes(s, 0.69, d + 0.1), panes(t, 0.69, d + 0.1), 0.038, 0.038, 0xb7e9d0, S.lamp, 4)
    }
    for (const u of [0, 1]) {
      b.quad(panes(u, 0), panes(u, 0, -2.58), panes(u, 1, -2.58), panes(u, 1), 0x375f71, S.metal)
    }
    b.quad(a.base, c.base, foot(c.base), foot(a.base), 0xaaa69d)
    fill(windows, panes, 0xffffff)
  }
  const rng = random(288)
  for (const [i, center] of [span * 0.257, span * 0.76].entries()) {
    const front = 3.23
    const p = (u: number, y: number, d = front) => lobby(center + u, landing + y, d)
    const box = (
      u: number,
      y: number,
      d: number,
      w: number,
      h: number,
      t: number,
      color: number,
      k: number = S.metal,
    ) => b.box(...p(u, y, d), w, h, t, color, k, angle)
    // Head and return panels are blue with coloured marine reliefs.
    box(0, 2.895, 1.46, 5.91, 0.531, 3.84, navy)
    for (const s of [-1, 1]) {
      box(2.81 * s, 1.34, 1.46, 0.213, 2.68, 3.84, 0x22516b)
      box(2.706 * s, 1.344, front + 0.162, 0.068, 2.66, 0.068, silver)
      for (let j = 0; j < 12; j++) {
        const u = 2.81 * s,
          y = 0.18 + rng() * 2.44
        const branch = p(u + 0.041 * s, y, front + 0.155)
        b.rod(
          branch,
          p(u + 0.102 * s, y + 0.116, front + 0.152),
          0.052,
          0.018,
          j % 2 ? 0xcf4648 : 0xf38b4b,
          S.letterLight,
          4,
        )
      }
    }
    for (let j = 0; j < 5; j++) {
      const u = (j - 2) * 1.062
      box(u, 1.316, front, 1.059, 2.628, 0.124, 0x213746, S.darkGlass)
      for (const k of [-1, 1]) box(u + k * 0.5, 1.305, front + 0.078, 0.056, 2.609, 0.081, silver)
      for (const y of [0.169, 1.044, 2.431]) box(u, y, front + 0.077, 1.012, 0.073, 0.076, 0xb4babb)
      box(u + 0.351, 1.102, front + 0.177, 0.041, 0.438, 0.074, white)
      box(u, 2.509, front + 0.093, 0.487, 0.077, 0.042, 0x4ee9a3, S.lamp)
    }
    const lower = surface(
      p(-2.49, 2.674, front + 0.171),
      p(2.49, 2.674, front + 0.171),
      p(2.49, 3.123, front + 0.171),
      p(-2.49, 3.123, front + 0.171),
    )
    decal(labels, lower, 0, 1, 0, 1, 452 + i * 227, 213)
  }
}

function decal(b: Batch, p: Patch, u: number, t: number, v: number, w: number, y: number, height: number) {
  // Narrow dark edges behind the letters give the sign a visible return.
  for (const d of [0.072, 0.156]) {
    const shift = d < 0.1 ? 0.007 : 0
    b.quad(
      p(u, v - shift, d),
      p(t, v - shift, d),
      p(t, w - shift, d),
      p(u, w - shift, d),
      d < 0.1 ? 0x303539 : 0xffffff,
      0,
      1,
      height / 1024,
      0,
      1 - (y + height) / 1024,
    )
  }
}

function lettering() {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  function word(text: string, font: string, x: number, y: number, w: number, h: number, color: string) {
    if (!ctx) return
    ctx.save()
    ctx.font = font
    const m = ctx.measureText(text)
    ctx.translate(x, y)
    ctx.scale(w / m.width, h / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent))
    ctx.fillStyle = color
    ctx.fillText(text, 0, m.actualBoundingBoxAscent)
    ctx.restore()
  }
  const red = '#c32c2e',
    grey = '#35424c'
  word("Ripley's", 'italic bold 168px Georgia,serif', 17, 44, 703, 182, red)
  word('AQUARIUM', '900 220px Arial,sans-serif', 76, 219, 1046, 211, grey)
  word('of', 'italic bold 155px Georgia,serif', 1135, 244, 125, 111, red)
  word('CANADA', '900 220px Arial,sans-serif', 1272, 221, 753, 177, red)
  // Shark silhouette on the projecting entrance and east service fascia.
  ctx.beginPath()
  ctx.moveTo(666, 118)
  ctx.bezierCurveTo(769, 116, 798, 146, 899, 113)
  ctx.lineTo(876, 45)
  ctx.quadraticCurveTo(930, 58, 966, 109)
  ctx.bezierCurveTo(1040, 114, 1085, 144, 1147, 188)
  ctx.quadraticCurveTo(1107, 203, 1043, 195)
  ctx.lineTo(1064, 218)
  ctx.lineTo(1012, 194)
  ctx.lineTo(953, 205)
  ctx.lineTo(964, 182)
  ctx.bezierCurveTo(849, 170, 763, 142, 666, 118)
  ctx.fillStyle = grey
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(755, 134)
  ctx.quadraticCurveTo(893, 147, 1121, 188)
  ctx.quadraticCurveTo(991, 201, 755, 134)
  ctx.fillStyle = '#d0d5d0'
  ctx.fill()
  ctx.fillStyle = '#151b1f'
  ctx.beginPath()
  ctx.arc(1082, 163, 7, 0, Math.PI * 2)
  ctx.fill()
  word('EXIT', '900 176px Arial,sans-serif', 744, 473, 560, 160, '#fcfaf3')
  word('ENTRANCE', '900 176px Arial,sans-serif', 336, 701, 1376, 160, '#fcfaf3')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function createAquarium(material: T.Material) {
  const group = new T.Group()
  group.name = 'Aquarium at 288 Bremner Boulevard'
  const b = new Batch(),
    glass = new Batch(),
    signs = new Batch()
  body(b)
  entry(b, glass, signs)
  const fascia = (i: number) => surface(shell[i].lip, shell[i + 1].lip, shell[i + 1].cap, shell[i].cap)
  decal(signs, fascia(0), 0.558, 0.963, 0.064, 0.984, 0, 440)
  decal(signs, fascia(5), 0.032, 0.982, 0.076, 0.946, 0, 440)
  // The highest letters follow the taper of the folded panel. Compensate
  // for the increase in height across the east face to keep the baseline.
  const east = fascia(9)
  decal(signs, (u, v, d) => east(u, 0.088 + v * (0.83 - 0.365 * u), d), 0.045, 0.553, 0, 1, 0, 440)
  const mesh = b.mesh(material, true)
  mesh.name = 'Aquarium folded aluminium, shoal and lobby'
  group.add(mesh)
  const glazing = glass.mesh(
    new T.MeshStandardMaterial({
      color: 0x85bcc9,
      roughness: 0.118,
      metalness: 0.29,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  glazing.material.forceSinglePass = true
  glazing.name = 'Aquarium curtain wall'
  glazing.userData.bake = false
  group.add(glazing)
  const map = lettering()
  const letters = signs.mesh(
    new T.MeshStandardMaterial({
      map: map ?? null,
      vertexColors: true,
      roughness: 0.63,
      alphaTest: 0.34,
      emissiveMap: map ?? null,
      emissive: 0xffffff,
      emissiveIntensity: 0.27,
    }),
  )
  letters.geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      signs.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  letters.name = "Ripley's Aquarium of Canada"
  letters.userData.bake = false
  group.add(letters)
  return group
}
