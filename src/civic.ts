import {
  CanvasTexture,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LOD,
  type Material,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { inside, type Point } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// Local survey frames adapted from © OpenStreetMap contributors (ODbL).
// Union Station 14744491, City Hall 198500761, tower outlines 27767543/4,
// reflecting pool 25795356, Toronto sign 851806479, walkway 27944798.
const station = { x: -598.9, z: 384.2, angle: Math.PI - 0.286 }
const hall = { x: -864, z: -515.5, angle: -0.286 }
const tau = 2 * Math.PI
const ivory = 0xddd7c9
const limestone = 0xd3c5ac
const bronze = 0x655849
const frame = 0x393d39
const glass = 0x263539
const steelColor = 0x8b9393

function rect(x: number, z: number, w: number, d: number) {
  return [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2]
}
function project(origin: typeof station, ring: number[]) {
  const c = Math.cos(origin.angle),
    s = Math.sin(origin.angle)
  return ring.map((v, i) =>
    i % 2 ? origin.z + s * ring[i - 1] + c * v : origin.x + c * v - s * ring[i + 1],
  )
}

const columns: Point[] = []
const clock: Point = [-3.72, 10.1]
const stationSides = [-1, 1]
const stallCenters = stationSides.flatMap((side) => [9.9, 18.16].map((x) => x * side))
const bannerPosts = [-4, -3, -2, -1, 0, 1, 2, 3, 4]
const benches: Point[] = [-44, -31, 39].flatMap((x) => [84, 109, 140, 156].map((z): Point => [x, z]))
const bollards = Array.from({ length: 37 }, (_, i) => i - 18)
  .filter((i) => Math.abs(i) > 2)
  .map((i) => i * 2.58)
const walks: [number, number, number, number][] = [
  [-63, 52, -63, 175],
  [-63, 175, 65, 175],
  [65, 175, 65, 37],
]
const piers = walks.flatMap(([x, z, u, v]) => {
  const num = Math.ceil(Math.hypot(u - x, v - z) / 14)
  return Array.from({ length: num }, (_, j) => {
    const t = (j + 0.5) / num
    return { x: x + (u - x) * t, z: z + (v - z) * t, w: x === u ? 2.42 : 0.76, d: x === u ? 0.76 : 2.42 }
  })
})
for (const side of [-1, 1]) {
  for (let i = 0; i < 5; i++) columns.push([(i + 0.5) * 4.42 * side, 0])
  for (const x of [25.4, 29.8, 35.1]) for (const z of [0, 2.5]) columns.push([x * side, z])
}

export const civicFootprints = [
  ...[
    rect(0, -23.5, 230, 37),
    rect(0, -67, 226, 50),
    rect(...clock, 1.13, 1.13),
    ...stallCenters.map((x) => rect(x, 4.27, 7.93, 3.1)),
    ...stationSides.flatMap((side) => [
      rect(25.62 * side, 7.15, 1.13, 1.13),
      ...[8.89, 14.13, 19.37].map((x) => rect(x * side, 10.87, 4.72, 1.06)),
      ...[36.4, 40.65, 44.9].map((x) => rect(x * side, 14.03, 2.82, 0.86)),
    ]),
    rect(-11.05, 0, 17.68, 0.14),
    rect(11.05, 0, 17.68, 0.14),
    ...[-1, 1].flatMap((s) => [rect(s * 108, -3.25, 14, 3.5), rect(s * 39, -1.86, 3, 6.66)]),
    ...bollards.map((x) => rect(x, 14, 0.24, 0.24)),
    ...columns.map(([x, z]) => rect(x, z, 1.78, 1.78)),
  ].map((r) => project(station, r)),
  ...[
    rect(0, -5, 114, 106),
    rect(8.75, 144.5, 55.6, 30.9),
    rect(-4, 126.7, 27, 1.8),
    rect(52, 112, 6, 20),
    ...benches.map(([x, z]) => rect(x, z, 4.86, 0.78)),
    ...piers.map(({ x, z, w, d }) => rect(x, z, w, d)),
    ...[13, 21.7, 30.3].flatMap((x) => [rect(x, 127, 1.55, 3.9), rect(x, 161, 1.55, 2.7)]),
  ].map((r) => project(hall, r)),
]

export function omitCivic(x: number, z: number, height: number) {
  // The city layer resolves the elevated walkway into one solid, ground-level wall.
  if (height < 6 && Math.hypot(x + 830, z + 387) < 4) return true
  // The municipal footprints project each overhead arch onto the pool.
  if (height === 5.1 && Math.hypot(x + 802, z + 382) < 10) return true
  if (Math.hypot(x - hall.x, z - hall.z) < 48) return true
  const u = (x - station.x) * Math.cos(station.angle) + (z - station.z) * Math.sin(station.angle)
  const v = (z - station.z) * Math.cos(station.angle) - (x - station.x) * Math.sin(station.angle)
  return Math.abs(u) < 114 && v < 2 && v > -91 && height < 44
}

// Two large railway concourse outlines include the colonnade. Their centroids
// lie outside the custom station. Cut just their north ends, keeping the rest
// of the platforms, overpasses and concourse in the survey and in the bake.
export function clipCivic(h: number, r: number[]) {
  if (h !== 9.6 && h !== 16.4) return r
  const c = Math.cos(station.angle),
    s = Math.sin(station.angle)
  if (!inside(r, station.x + 3 * s, station.z - 3 * c)) return r
  // Clip against a single half-plane two metres behind the modelled wall,
  // leaving clearance for any trim generated on the cut face.
  const distance = (i: number) => (r[i + 1] - station.z) * c - (r[i] - station.x) * s + 7
  const output: number[] = []
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const a = distance(j),
      b = distance(i)
    if (a < 0 !== b < 0) {
      const t = a / (a - b)
      output.push(r[j] + (r[i] - r[j]) * t, r[j + 1] + (r[i + 1] - r[j + 1]) * t)
    }
    if (b < 0) output.push(r[i], r[i + 1])
  }
  return output
}

function stationClock(b: Batch) {
  const [x, z] = clock
  b.box(x, 0.28, z, 0.88, 0.56, 0.88, frame)
  b.rod([x, 0.56, z], [x, 3.6, z], 0.22, 0.14, frame, S.metal, 10)
  b.box(x, 4.27, z, 1.28, 1.46, 1.28, frame)
  b.box(x, 5.03, z, 1.48, 0.14, 1.48, bronze)
  b.rod([x, 5.08, z], [x, 5.64, z], 0.55, 0.07, frame, S.metal, 8)
  for (const dir of [-1, 1]) {
    b.rod([x + dir * 0.556, 5.063, z], [x + dir * 0.556, 5.37, z], 0.074, 0.028, bronze, S.metal, 6)
    b.rod([x, 3.096, z], [x + dir * 0.511, 3.613, z], 0.06, 0.03, frame, S.metal, 5)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4,
      c = Math.cos(a),
      s = Math.sin(a)
    const dial = (angle: number, r: number, offset: number): Vec => [
      x + Math.sin(angle) * r * c + offset * s,
      4.27 + Math.cos(angle) * r,
      z - Math.sin(angle) * r * s + offset * c,
    ]
    for (let j = 0; j < 24; j++) {
      const arc = (j * tau) / 24
      b.quad(
        dial(arc, 0.51, 0.65),
        dial(arc, 0.01, 0.65),
        dial(arc + tau / 24, 0.01, 0.65),
        dial(arc + tau / 24, 0.51, 0.65),
        0xfff1ce,
        S.lamp,
      )
      if (j % 2 === 0) b.rod(dial(arc, 0.43, 0.67), dial(arc, 0.48, 0.67), 0.022, 0.022, frame, S.metal, 4)
    }
    b.rod(dial(0, 0, 0.68), dial(-0.89, 0.31, 0.68), 0.037, 0.023, frame, S.metal, 5)
    b.rod(dial(0, 0, 0.69), dial(1.07, 0.41, 0.69), 0.029, 0.016, frame, S.metal, 5)
  }
}

// The forecourt was dressed for Union Summer in the August 2026 panorama.
// Alternate green festival banners with original festival artwork. Reserve
// the right edge for the stacked rail wayfinding signs and vendor canopies.
function summerGraphics(ctx: CanvasRenderingContext2D) {
  ctx.save()
  const circle = (x: number, y: number, r: number, c: string) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fillStyle = c
    ctx.fill()
  }
  for (let i = 0; i < 5; i++) {
    ctx.save()
    ctx.translate(i * 307, 228)
    ctx.beginPath()
    ctx.rect(0, 0, 303, 790)
    ctx.clip()
    ctx.fillStyle = ['#45a245', '#27312b', '#ef9a28', '#203c47', '#ffd278'][i]
    ctx.fillRect(0, 0, 303, 787)
    for (const [x, y] of [
      [-16, 101],
      [322, 711],
      [14, 771],
      [277, 181],
    ]) {
      for (let j = 0; j < 6; j++) {
        ctx.beginPath()
        const a = (j * tau) / 6
        ctx.ellipse(x + Math.cos(a) * 61, y + Math.sin(a) * 38, 56, 19, a, 0, tau)
        ctx.fillStyle = ['#c9cf42', '#16714e', '#bcd647', '#f13c75'][j % 4]
        ctx.fill()
      }
      circle(x, y, 31, '#f94c80')
    }
    if (i === 0) {
      ctx.save()
      ctx.translate(158, 443)
      ctx.rotate(-Math.PI / 2)
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 82px Arial'
      ctx.fillText('Union Summer', 0, 0, 546)
      ctx.font = 'bold 38px Arial'
      ctx.fillText('Presented by TD', 0, 49, 475)
      ctx.restore()
    } else if (i === 1 || i === 3) {
      // A guitar and a conga silhouette on opposite sides of the portico.
      ctx.translate(144, 535)
      ctx.rotate(i === 1 ? 0.221 : -0.239)
      if (i === 1) {
        ctx.fillStyle = '#c98036'
        ctx.fillRect(-26, -416, 52, 416)
        circle(0, -84, 108, '#d59539')
        circle(0, 91, 147, '#ebb651')
        circle(0, -11, 63, '#3b281e')
        ctx.fillStyle = '#f7dec0'
        for (let k = -2; k <= 2; k++) ctx.fillRect(k * 10, -409, 3, 556)
      } else {
        for (let j = -6; j <= 6; j++) {
          ctx.fillStyle = j % 2 ? '#915021' : '#b66334'
          ctx.fillRect(j * 23, -168, 25, 431)
        }
        for (const y of [-184, -156, 26, 176]) {
          ctx.fillStyle = '#44271f'
          ctx.fillRect(-152, y, 306, 17)
        }
        ctx.fillStyle = '#fde4bd'
        ctx.beginPath()
        ctx.ellipse(0, -180, 146, 37, 0, 0, tau)
        ctx.fill()
      }
    } else {
      for (const [x, y, r] of [
        [18, 307, 117],
        [223, 509, 137],
        [34, 717, 115],
      ]) {
        circle(x, y, r, '#fff5d0')
        circle(x, y, r - 14, i === 2 ? '#f36720' : '#71a340')
        for (let j = 0; j < 9; j++) {
          const a = (j * tau) / 9
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12))
          ctx.strokeStyle = '#fce8af'
          ctx.lineWidth = 6
          ctx.stroke()
        }
      }
    }
    ctx.restore()
    ctx.fillStyle = '#f8f8f3'
    ctx.fillRect(i * 307, 228, 303, 86)
    ctx.fillStyle = '#36424c'
    ctx.font = 'bold 32px Arial'
    ctx.fillText('Union', i * 307 + 88, 282)
    ctx.fillStyle = '#268143'
    ctx.fillRect(i * 307 + 193, 240, 78, 58)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 39px Arial'
    ctx.fillText('TD', i * 307 + 231, 284)
  }
  ctx.fillStyle = '#393c40'
  ctx.fillRect(1536, 228, 246, 790)
  for (const [i, [name, col]] of [
    ['VIA', '#ffc526'],
    ['GO', '#77b33d'],
    ['UP', '#edeade'],
    ['TTC', '#ed3436'],
  ].entries()) {
    ctx.fillStyle = col
    ctx.font = 'bold italic 81px Arial'
    ctx.fillText(name, 1659, 348 + i * 193, 199)
    ctx.fillStyle = '#deded8'
    ctx.fillRect(1536, 415 + i * 193, 246, 6)
  }
  ctx.translate(1812, 624)
  ctx.rotate(-Math.PI / 2)
  for (const [j, text] of ['Union Summer', 'WICKED CARIB', 'Union', 'Information'].entries()) {
    ctx.fillStyle = j % 2 ? '#272724' : '#218044'
    ctx.fillRect(-387, j * 57, 774, 54)
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 46px Arial'
    ctx.fillText(text, 0, j * 57 + 43, 727)
  }
  ctx.restore()
}

// One alpha-tested, local atlas for incised lettering and vertical banners.
function stationSigns() {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.textAlign = 'center'
  ctx.fillStyle = '#74654f'
  ctx.font = 'bold 61px Georgia, serif'
  ctx.fillText('U N I O N    S T A T I O N', 1024, 87)
  ctx.font = '32px Georgia, serif'
  ctx.fillText(
    'E R E C T E D   B Y   T H E   T O R O N T O   T E R M I N A L S   R A I L W A Y   C O M P A N Y',
    1024,
    136,
    1230,
  )
  ctx.fillText('A N N O    D O M I N I    M C M X X V I I', 1024, 182)
  for (const [i, lines] of [
    ['CANADIAN', 'PACIFIC', 'RAILWAY'],
    ['GRAND', 'TRUNK', 'RAILWAY'],
  ].entries()) {
    for (const [j, text] of lines.entries())
      ctx.fillText(text.split('').join(' '), 180 + 1688 * i, 72 + 49 * j)
  }
  summerGraphics(ctx)
  const b = new Batch()
  const decal = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    u: number,
    v: number,
    s: number,
    t: number,
  ) => {
    b.wall(
      x - w / 2,
      z,
      x + w / 2,
      z,
      y - h / 2,
      y + h / 2,
      0xffffff,
      0,
      s / 2048,
      t / 1024,
      u / 2048,
      1 - (v + t) / 1024,
    )
  }
  decal(0, 17.3, 1.04, 46, 4.7, 0, 0, 2048, 214)
  for (const i of bannerPosts) {
    const panel = i % 2 === 0 ? [1, 2, 3, 4, 3][(i + 4) / 2] : 0
    decal(i * 4.42, 7.509, -0.39, 2.074, 8.51, panel * 307 + 2, 230, 299, 781)
  }
  for (const side of stationSides) {
    const x = side * 25.62
    for (let j = 0; j < 4; j++) {
      const a = (j * tau) / 4,
        c = Math.cos(a),
        s = Math.sin(a)
      const vertex = (k: number, y: number): Vec => [x + 0.546 * s + c * k, y, 7.15 + 0.546 * c - s * k]
      b.quad(
        vertex(-0.496, 1.301),
        vertex(0.496, 1.301),
        vertex(0.496, 5.464),
        vertex(-0.496, 5.464),
        0xffffff,
        0,
        241 / 2048,
        772 / 1024,
        1538 / 2048,
        22 / 1024,
      )
    }
  }
  for (const [i, x] of stallCenters.entries()) {
    const row = [0, 2, 1, 3][i]
    b.quad(
      [x - 3.86, 3.175, 5.954],
      [x - 3.86, 2.86, 5.954],
      [x + 3.86, 2.86, 5.954],
      [x + 3.86, 3.175, 5.954],
      0xffffff,
      0,
      49 / 2048,
      762 / 1024,
      (1814 + row * 57) / 2048,
      19 / 1024,
    )
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const sign = b.mesh(new MeshStandardMaterial({ map, alphaTest: 0.34, side: DoubleSide, roughness: 0.94 }))
  sign.geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      b.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  sign.name = 'Union Station inscription, transit pylons and Union Summer banners'
  sign.userData.bake = false
  return sign
}

function sidePortal(b: Batch, x: number) {
  const arc = (a: number, r: number): Vec => [x + r * Math.sin(a), 8.12 + r * Math.cos(a), -4.672]
  b.wall(x - 3.36, -4.76, x + 3.36, -4.76, 0.06, 8.121, 0x1f2829, S.darkGlass)
  for (let j = 0; j < 24; j++) {
    const a = Math.PI * (j / 24 - 0.5),
      t = Math.PI * ((j + 1) / 24 - 0.5)
    const p = arc(a, 3.36),
      q = arc(t, 3.36)
    b.quad(p, [x, 8.12, -4.699], q, q, 0x242b2a, S.darkGlass)
    b.quad(p, q, arc(t, 3.816), arc(a, 3.816), j % 2 ? limestone : 0xc6baa4)
  }
  for (let i = -8; i <= 8; i++) {
    const u = i * 0.411
    b.box(x + u, 5.51, -4.545, 0.071, 5.6, 0.117, frame, S.metal)
    const h = Math.sqrt(3.36 ** 2 - u * u)
    b.box(x + u, 8.125 + h / 2, -4.531, 0.069, h, 0.094, frame, S.metal)
  }
  for (const y of [2.77, 3.532, 5.07, 6.62, 8.161]) b.box(x, y, -4.523, 6.71, 0.104, 0.186, frame, S.metal)
  for (let j = -2; j <= 2; j++) b.box(x + j * 1.294, 1.372, -4.461, 0.117, 2.73, 0.222, frame, S.metal)
  b.box(x, 2.586, -4.542, 6.61, 0.44, 0.378, bronze, S.metal)
  b.rod([x, 8.45, -2.695], [x, 13.207, -2.695], 0.028, 0.028, bronze, S.metal, 5)
  b.rod([x, 7.598, -2.695], [x, 8.45, -2.695], 0.319, 0.319, 0xffdfac, S.lamp, 8)
  for (const y of [7.525, 8.474]) b.box(x, y, -2.695, 0.733, 0.119, 0.733, frame, S.metal)
  for (let k = 0; k < 4; k++) {
    const u = x + (k - 1.5) * 3.579
    const edge = (a: number, r: number): Vec => [u + Math.sin(a) * r, 14.73 + Math.cos(a) * r, 3.402]
    for (let n = 0; n < 18; n++) {
      const a = (n * tau) / 18,
        q = ((n + 1) * tau) / 18
      b.quad(edge(a, 0.316), edge(q, 0.316), edge(q, 0.532), edge(a, 0.532), n % 2 ? 0x908170 : 0x796b5a)
    }
  }
}

function summerPlaza(b: Batch) {
  const dark = 0x252827
  b.floor([rect(0, 4.006, 215, 17.61)], 0.027, 0xaea69b, S.paver, 1.3)
  for (const side of stationSides) {
    const x = side * 25.62,
      z = 7.15
    b.box(x, 2.766, z, 1.072, 5.532, 1.072, dark, S.metal)
    b.box(x, 5.727, z, 0.983, 0.43, 0.983, 0xf0ede2, S.lamp)
    for (let k = 0; k < 4; k++)
      b.box(
        x + 0.54 * (k % 2 ? 1 : -1),
        3.031,
        z + 0.54 * (k < 2 ? 1 : -1),
        0.068,
        6.062,
        0.068,
        dark,
        S.metal,
      )
    for (const y of [0.124, 1.262, 2.318, 3.361, 4.411, 5.51, 5.746, 6.021])
      b.box(x, y, z, 1.155, 0.066, 1.155, frame, S.metal)
    for (const u of [36.4, 40.65, 44.9])
      b.box(u * side, 0.274, 14.03, 2.82, 0.55, 0.86, u === 36.4 ? limestone : bronze)
    // Cedar planters flank the forecourt entrance without closing the path.
    for (const u of [8.89, 14.13, 19.37]) {
      const x = u * side,
        z = 10.87
      b.box(x, 0.416, z, 4.72, 0.78, 1.058, 0x885d3e)
      for (let k = 0; k < 6; k++)
        b.box(x, 0.087 + k * 0.128, z + 0.53, 4.761, 0.109, 0.047, k % 2 ? 0xa97145 : 0xb68055)
      b.box(x, 0.808, z, 4.762, 0.082, 1.087, 0xb48250)
      b.box(x, 0.932, z, 4.572, 0.229, 0.864, 0x365327, S.turf)
      for (let j = 0; j < 49; j++) {
        const a = j * 2.398,
          x0 = x + 2.191 * Math.sin(a),
          z0 = z + 0.27 * Math.cos(3 * a)
        const y = 0.923 + 0.557 * (0.46 + 0.54 * Math.cos(5 * a))
        const p: Vec = [x0 + 0.264 * Math.sin(7 * a), y, z0 + 0.265 * Math.cos(a)]
        b.quad(
          [x0 - 0.143, 0.84, z0 - 0.069],
          [x0 + 0.159, 0.841, z0 + 0.049],
          p,
          p,
          j % 2 ? 0x5d7738 : 0x809134,
        )
      }
    }
  }
  for (const x of stallCenters) {
    b.box(x, 1.419, 2.747, 7.884, 2.821, 0.113, 0x472e22)
    b.box(x, 3.058, 4.269, 7.94, 0.287, 3.333, 0x2e302d)
    // Deep counters, service hatches and an independently lit soffit.
    b.box(x, 1.63, 2.844, 6.78, 1.357, 0.1, 0x252726, S.darkGlass)
    b.box(x, 0.563, 5.517, 7.74, 1.082, 0.452, 0x96623c)
    b.box(x, 1.128, 5.542, 7.82, 0.095, 0.731, 0xd1b094)
    for (let j = 0; j < 7; j++)
      b.box(x, 0.12 + j * 0.141, 5.753, 7.74, 0.11, 0.039, j % 2 ? 0xb68556 : 0xad7846)
    for (const dx of [-3.844, 0, 3.844]) {
      b.box(x + dx, 1.473, 5.672, 0.122, 2.93, 0.121, 0x8a6241)
      if (dx !== 0) b.box(x + dx, 1.454, 4.14, 0.121, 2.881, 2.79, 0x905b3a)
    }
    for (const dx of [-2.7, -0.891, 0.891, 2.7]) {
      b.box(x + dx, 2.907, 4.968, 1.15, 0.048, 0.282, 0xffcf89, S.lamp)
      b.box(x + dx, 1.318, 5.466, 0.481, 0.308, 0.293, 0x403933)
      b.box(x + dx, 2.64, 5.506, 1.235, 0.472, 0.038, dark)
      for (let k = 0; k < 5; k++)
        b.wall(
          x + dx - 0.452,
          5.544,
          x + dx + 0.437 - 0.09 * (k % 3),
          5.544,
          2.483 + k * 0.077,
          2.499 + k * 0.077,
          0xf8e4b4,
        )
    }
  }
}

function union(detail: boolean) {
  const b = new Batch()
  b.box(0, 8.25, -23.5, 230, 16.5, 37, limestone)
  // Cool limestone at either wing, much deeper occlusion inside the portico.
  for (const side of stationSides)
    b.wall(side * 77.5 - 37.5, -4.98, side * 77.5 + 37.5, -4.98, 0, 16.48, 0xffffff, S.stone, 22, 4.8)
  b.wall(-40, -4.98, 40, -4.98, 0, 16.48, 0x9d9588, S.stone, 20, 4.1)
  b.box(0, 5.05, -67, 226, 10.1, 50, 0x908c82)
  b.box(0, 18, -26, 80, 16.5, 29, limestone)
  b.box(0, 19.2, -26, 81.2, 0.57, 30.2, ivory)
  b.box(0, 26, -26, 81.4, 0.68, 30.4, ivory)
  const eaves: Vec[] = [
    [-40, 26.33, -11],
    [40, 26.33, -11],
    [40, 26.33, -41],
    [-40, 26.33, -41],
  ]
  const ridge: Vec[] = [
    [-29, 32.5, -25],
    [29, 32.5, -25],
    [29, 32.5, -27],
    [-29, 32.5, -27],
  ]
  for (let i = 0; i < 4; i++)
    b.quad(eaves[i], eaves[(i + 1) % 4], ridge[(i + 1) % 4], ridge[i], 0x626a68, S.metal)
  b.box(0, 32.55, -26, 58, 0.18, 2, 0x606b68, S.metal)
  for (let i = -8; i <= 8; i++)
    b.wall(i * 4.5 - 1.38, -10.98, i * 4.5 + 1.38, -10.98, 20.1, 24.7, glass, S.darkGlass)

  b.box(0, 16.2, -5.3, 80, 6.1, 12.6, limestone)
  b.wall(-39.95, 1.014, 39.95, 1.014, 13.25, 19.25, 0xffffff, S.stone, 22, 1.5)
  for (const [height, w, d, h, col] of [
    [13.25, 80, 12.7, 0.4, ivory],
    [14.92, 80.5, 13.1, 0.31, bronze],
    [15.16, 81, 13.6, 0.36, ivory],
    [19.24, 81, 13.3, 0.28, bronze],
    [19.51, 82, 13.9, 0.31, ivory],
  ]) {
    b.box(0, height, -5.3, w, h, d, col)
  }
  for (const side of [-1, 1]) {
    b.box(side * 32, 14.37, -0.84, 14.7, 2.54, 8.4, limestone)
    b.box(side * 32, 15.77, -0.84, 15.1, 0.46, 9.12, ivory)
    b.box(side * 39, 6.6, -1.86, 3.0, 13.2, 6.66, limestone)
    b.box(side * 108, 8.86, -23, 14, 17.72, 43, limestone)
    b.box(side * 108, 17.81, -23, 15, 0.42, 44, ivory)
    b.box(side * 71, 15.81, -4.85, 61, 0.63, 1.15, ivory)
    b.box(side * 71, 15.36, -4.85, 61, 0.16, 0.69, bronze)
    if (detail) {
      sidePortal(b, side * 32)
      // Beaded oval cartouche either side of the railway inscription.
      const oval = (a: number, r: number, z: number): Vec => [
        side * 24.83 + r * Math.sin(a),
        17.24 + 1.64 * r * Math.cos(a),
        z,
      ]
      for (let n = 0; n < 28; n++) {
        const a = (n * tau) / 28,
          q = ((n + 1) * tau) / 28
        b.quad(
          oval(a, 0.52, 1.022),
          oval(q, 0.52, 1.022),
          oval(q, 0.67, 1.125),
          oval(a, 0.67, 1.125),
          0xb0a291,
        )
        b.quad(
          oval(a, 0.67, 1.125),
          oval(q, 0.67, 1.125),
          oval(q, 0.83, 1.023),
          oval(a, 0.83, 1.023),
          n % 2 ? 0xb9aa92 : limestone,
        )
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = side * (43 + i * 4.57)
      for (let j = 0; j < 3; j++) {
        const bottom = 1.1 + j * 4.92,
          top = bottom + 3.61 - j * 0.36
        if (detail && (i + 2 * j + side) % 4 === 1) {
          b.wall(x - 1.1, -4.95, x + 1.1, -4.95, bottom, top, 0x715e48, S.towerLight, 0, 0, 0.035)
        } else b.wall(x - 1.1, -4.95, x + 1.1, -4.95, bottom, top, glass, S.darkGlass)
        if (detail) {
          b.box(x, bottom, -4.81, 2.51, 0.24, 0.66, ivory)
          b.box(x, (bottom + top) / 2, -4.87, 0.093, top - bottom, 0.19, bronze)
          b.box(x, top - 0.88, -4.84, 2.19, 0.09, 0.17, bronze)
        }
      }
    }
  }
  // 22 Roman Doric columns, including the return pairs under both projecting ends.
  for (const [x, z] of columns) {
    const start = b.colors.length
    b.rod([x, 0, z], [x, 1.26, z], 1.01, 1.01, 0xa69681, 0, 8)
    b.rod([x, 1.26, z], [x, 12.36, z], 0.883, 0.781, limestone, 0, detail ? 16 : 8)
    b.box(x, 12.96, z, 2.13, 0.35, 2.13, ivory)
    if (detail) {
      b.rod([x, 1.23, z], [x, 1.36, z], 1.01, 0.89, ivory, 0, 16)
      b.rod([x, 12.09, z], [x, 12.28, z], 0.805, 0.85, 0xad9b87, 0, 16)
      b.rod([x, 12.28, z], [x, 12.79, z], 0.85, 1.04, ivory, 0, 16)
      for (const y of [4.93, 8.66]) {
        const radius = 0.896 - y * 0.009
        b.rod([x, y, z], [x, y + 0.028, z], radius, radius, 0x938778, 0, 16)
      }
      b.box(x, 1.24, z, 1.91, 0.075, 1.91, 0xc9b799)
      b.box(x, 12.81, z, 2.2, 0.069, 2.2, 0x988776)
      // The 1.7 m shafts fall below the volume probe spacing. Approximate the
      // sky occlusion towards the gallery, and the adjoining ceiling and base.
      for (let i = start; i < b.colors.length; i += 3) {
        const y = b.coords[i + 1]
        const factor = (0.675 + 0.325 * b.normals[i + 2]) * (y < 0.3 || y > 12.44 ? 0.65 : 1)
        for (let j = 0; j < 3; j++) b.colors[i + j] *= factor
      }
    }
  }
  for (let i = -5; i <= 5; i++) {
    const x = i * 4.42
    // Warm light through the recessed entrance transoms after sunset.
    b.wall(
      x - 1.75,
      -4.92,
      x + 1.75,
      -4.92,
      0.06,
      11.64,
      i % 2 === 0 ? 0x725338 : 0x574536,
      S.towerLight,
      0,
      0,
      0.022,
    )
    if (!detail) continue
    for (let j = -1; j <= 1; j++) b.box(x + j * 1.07, 5.78, -4.78, 0.104, 11.5, 0.22, frame, S.metal)
    for (let j = 0; j < 6; j++) b.box(x, 2.51 + 1.78 * j, -4.72, 3.6, 0.13, 0.31, bronze, S.metal)
    b.box(x, 3.63, -4.66, 2.85, 0.12, 0.46, 0xffce8f, S.lamp)
  }
  if (detail) {
    for (let i = -31; i <= 31; i++) b.box(i * 0.76, 19.02, 1.07, 0.35, 0.28, 0.35, ivory)
    for (const x of bollards) {
      b.rod([x, 0, 14], [x, 0.92, 14], 0.12, 0.12, steelColor, S.metal, 8)
      b.rod([x, 0.92, 14], [x, 0.98, 14], 0.12, 0.08, ivory, S.metal, 8)
    }
    for (const i of bannerPosts) {
      const x = i * 4.42
      for (const dx of [-0.989, 0.989])
        b.rod([x + dx, 11.74, -0.43], [x + dx, 13.36, -0.43], 0.03, 0.03, frame, S.metal, 4)
      b.box(x, 11.781, -0.425, 2.184, 0.052, 0.084, bronze, S.metal)
      b.box(x, 3.226, -0.425, 2.184, 0.041, 0.084, bronze, S.metal)
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = 4.42 * (i + 1) * side
        b.box(x, 1.11, 0, 2.81, 0.11, 0.24, frame, S.metal)
        for (let j = -5; j <= 5; j++)
          b.rod([x + j * 0.23, 0.03, 0], [x + j * 0.23, 1.16, 0], 0.035, 0.035, 0x50604e, S.metal, 4)
      }
    }
    stationClock(b)
    summerPlaza(b)
  }
  return b
}

function cityTower(b: Batch, east: boolean, detail: boolean) {
  const trace = (path: Point[]) =>
    new CatmullRomCurve3(path.map(([x, z]) => new Vector3(x, 0, z))).getSpacedPoints(detail ? 38 : 14)
  const outer = trace(
    east
      ? [
          [29.4, 30.5],
          [38.2, 14],
          [42.5, -6],
          [38.3, -21.4],
          [26.3, -32.7],
          [4.2, -43.4],
        ]
      : [
          [-32.3, 23.1],
          [-38.7, 7.1],
          [-40, -9.2],
          [-36.5, -19.2],
          [-30.9, -26.7],
          [-10.3, -39.3],
        ],
  )
  const inner = trace(
    east
      ? [
          [25, 26.7],
          [30.4, 11.5],
          [32.1, -2.3],
          [27.1, -18.1],
          [20.1, -25.6],
          [2.2, -36.2],
        ]
      : [
          [-27.7, 19.7],
          [-31.1, 1.9],
          [-29.3, -11.1],
          [-24.2, -20.5],
          [-8.5, -34.1],
        ],
  )
  const height = east ? 99.5 : 79.4
  const floors = east ? 25 : 19
  const story = (height - 11.8) / floors
  const vertex = (v: Vector3, y: number): Vec => [v.x, y, v.z]
  for (let i = 1; i < outer.length; i++) {
    const [a, c, d, e] = [outer[i - 1], outer[i], inner[i], inner[i - 1]]
    b.quad(vertex(a, height), vertex(c, height), vertex(d, height), vertex(e, height), 0x81827b)
    b.wall(a.x, a.z, c.x, c.z, 8, height, i % 2 ? 0xe6e0d1 : ivory)
    b.wall(d.x, d.z, e.x, e.z, 8, height - 0.8, 0x202b30, S.darkGlass)
    b.wall(d.x, d.z, e.x, e.z, height - 0.8, height, ivory)
    if (!detail) continue
    const t = Math.atan2(e.z - d.z, e.x - d.x)
    const tangent = Math.atan2(c.z - a.z, c.x - a.x)
    for (let k = 0; k < 3; k++) {
      const u = k / 3
      b.box(
        a.x + (c.x - a.x) * u,
        height / 2 + 4,
        a.z + (c.z - a.z) * u,
        0.18,
        height - 8,
        0.62,
        ivory,
        S.plain,
        tangent,
      )
    }
    for (let j = 0; j < floors; j++) {
      const y = 10 + j * story
      b.box(
        (d.x + e.x) / 2,
        y,
        (d.z + e.z) / 2,
        Math.hypot(d.x - e.x, d.z - e.z) + 0.03,
        0.36,
        0.65,
        0xbcc1c0,
        S.metal,
        t,
      )
      // Groups of adjacent offices share a warm ceiling strip. Mount
      // them just inside the mullions, facing the council chamber.
      const bay = Math.floor((i + (j % 3)) / 3)
      const occupancy = (bay * 13 + j * 17 + j * bay * 3 + (east ? 5 : 0)) % 29
      if (occupancy < 7) {
        const offset = east ? 0.09 : -0.09
        const pane = (v: Vector3, h: number): Vec => [
          v.x - Math.sin(t) * offset,
          h,
          v.z + Math.cos(t) * offset,
        ]
        const top = y + story - 0.31
        const base = top - (occupancy === 0 ? 1.2 : 0.67)
        const warm = [0x68492a, 0x503c2b, 0x403729][occupancy % 3]
        b.quad(pane(d, base), pane(e, base), pane(e, top), pane(d, top), warm, S.towerLight, 0, 0, 0.055)
      }
    }
    b.box(d.x, height / 2 + 4, d.z, 0.116, height - 8, 0.28, 0x899298, S.metal, t)
  }
  for (const i of [0, outer.length - 1]) {
    const o = outer[i],
      a = inner[i]
    // Violet uplights graze the two solid fins behind the Toronto sign.
    if (i === 0) {
      const ribs = detail ? 9 : 1
      for (let rib = 0; rib < ribs; rib++) {
        const start = o.clone().lerp(a, rib / ribs)
        const end = o.clone().lerp(a, (rib + 1) / ribs)
        b.quad(
          vertex(start, 8),
          vertex(end, 8),
          vertex(end, height),
          vertex(start, height),
          0x392463,
          S.towerLight,
          0,
          0,
          0.48,
        )
        const gain = 0.27 + 0.73 * Math.sin((Math.PI * (rib + 0.5)) / ribs) ** 2
        for (let k = b.colors.length - 12; k < b.colors.length; k++) {
          b.colors[k] *= gain * (k < b.colors.length - 6 ? 1 : 0.04)
        }
        if (rib) b.rod(vertex(start, 8), vertex(start, height), 0.07, 0.07, ivory, S.plain, 4)
      }
    } else b.wall(o.x, o.z, a.x, a.z, 8, height, 0xc0baa9)
    const angle = Math.atan2(a.z - o.z, a.x - o.x)
    b.box(o.x, 4 + height / 2, o.z, 0.64, height - 8, 0.9, ivory, S.plain, angle)
    b.box(a.x, 4 + height / 2, a.z, 1.2, height - 8, 1.1, 0xf3ede4, S.plain, angle)
  }
}

function chamber(b: Batch, detail: boolean) {
  const profile = [
    [8, 5],
    [13, 6.5],
    [15.8, 14],
    [19, 23.6],
    [20.4, 23.6],
    [21.5, 20],
    [23.8, 9],
    [24.3, 3.8],
    [25, 3.6],
    [25, 0.1],
  ]
  const shades = [0, 0xb1b4aa, 0x5e605d, 0x3a4245, 0x252624, ivory, 0xf4f1e8, ivory, 0x576467, 0xa1a59b]
  const count = detail ? 56 : 24
  const p = (i: number, [y, r]: number[]): Vec => [
    r * Math.cos((i * tau) / count),
    y,
    r * Math.sin((i * tau) / count),
  ]
  for (let i = 0; i < count; i++)
    for (let j = 1; j < profile.length; j++) {
      const a = profile[j - 1],
        c = profile[j]
      b.quad(p(i, a), p(i, c), p(i + 1, c), p(i + 1, a), shades[j], j === 4 ? S.darkGlass : S.plain)
    }
}

function elevatedWalkway(b: Batch, detail: boolean) {
  function beam(x: number, z: number, u: number, v: number) {
    const span = Math.hypot(u - x, v - z)
    const angle = Math.atan2(v - z, u - x)
    b.box((x + u) / 2, 4.58, (z + v) / 2, span + 1, 1.53, 5.8, 0xb6afa3, S.plain, angle)
    b.box((x + u) / 2, 5.4, (z + v) / 2, span + 1, 0.15, 5.93, ivory, S.plain, angle)
  }
  for (const params of walks) beam(...params)
  for (const { x, z, w, d } of piers) b.box(x, 1.93, z, w, 3.86, d, 0x938b7b)
  const ramp = new CatmullRomCurve3(
    [
      [9, 8.3, 50],
      [27, 8.2, 55],
      [47, 7.2, 72],
      [52, 4.9, 91],
      [52, 0.23, 122],
    ].map((p) => new Vector3(...p)),
  )
  const route = ramp.getSpacedPoints(detail ? 28 : 10)
  const at = (i: number, dx: number, dy: number): Vec => {
    const t = ramp.getTangentAt(i / (route.length - 1))
    const v = route[i]
    return [v.x - t.z * dx, v.y + dy, v.z + t.x * dx]
  }
  for (let i = 1; i < route.length; i++) {
    b.quad(at(i - 1, -3, 0), at(i - 1, 3, 0), at(i, 3, 0), at(i, -3, 0), 0xb0aaa0)
    for (const d of [-3, 3]) {
      b.quad(at(i - 1, d, -0.9), at(i - 1, d, 1.23), at(i, d, 1.23), at(i, d, -0.9), limestone)
      b.rod(at(i - 1, d, 1.23), at(i, d, 1.23), 0.13, 0.13, ivory, 0, 4)
    }
    if (i % 5 === 0 && route[i].y > 1.5)
      b.box(route[i].x, route[i].y * 0.5, route[i].z, 1.4, route[i].y, 1.4, 0x8f897d)
  }
}

function reflectingPool(b: Batch, detail: boolean) {
  b.box(8.75, 0.065, 144.5, 55.6, 0.15, 30.9, 0x756f64)
  b.floor([rect(8.75, 144.5, 54.7, 30.1)], 0.155, 0x395958, S.water)
  for (const side of [-1, 1]) {
    b.box(8.75 + side * 27.65, 0.15, 144.5, 0.59, 0.32, 31.42, limestone)
    b.box(8.75, 0.15, 144.5 + side * 15.46, 54.83, 0.32, 0.59, limestone)
  }
  for (const x of [13, 21.7, 30.3]) {
    const count = detail ? 36 : 14
    const arch = (i: number, dx: number, dy: number): Vec => {
      const t = i / count
      return [x + dx, 0.42 + dy + 31.4 * t * (1 - t), 127.1 + t * 34.8]
    }
    for (let i = 1; i <= count; i++) {
      b.quad(
        arch(i - 1, -0.72, 0.74),
        arch(i, -0.72, 0.74),
        arch(i, 0.72, 0.74),
        arch(i - 1, 0.72, 0.74),
        ivory,
      )
      b.quad(arch(i - 1, 0.72, 0), arch(i, 0.72, 0), arch(i, -0.72, 0), arch(i - 1, -0.72, 0), 0x887f6f)
      for (const dx of [-0.72, 0.72])
        b.quad(arch(i - 1, dx, 0), arch(i - 1, dx, 0.74), arch(i, dx, 0.74), arch(i, dx, 0), limestone)
      if (detail && i % 3 === 0) b.rod(arch(i, 0, -0.11), arch(i, 0, 0.06), 0.13, 0.13, frame, 0, 6)
    }
    for (const z of [127.15, 161.85]) b.box(x, 0.59, z, 1.78, 1.19, 1.7, 0x918a7b)
  }
}

function torontoLetters(b: Batch) {
  b.box(-4, 0.26, 126.7, 26.7, 0.48, 1.7, 0x191c20)
  const first = b.colors.length
  const colors = [0x05bcea, 0xd308cb, 0xf98a11, 0x09c13e, 0x2b47df, 0xb62dff, 0xfe730d]
  for (const [index, letter] of Array.from('TORONTO').entries()) {
    const color = colors[index]
    const base = -12.85 + index * 2.95
    const bar = (x: number, y: number, w: number, h: number) =>
      b.box(base + x, y + 0.5, 126.7, w, h, 0.84, color)
    const diagonal = (l: number, y: number, u: number, t: number) => {
      const p = (x: number, h: number, z: number): Vec => [x + base, 0.5 + h, z + 126.7]
      for (const z of [-0.42, 0.42])
        b.quad(p(l - 0.36, y, z), p(l + 0.36, y, z), p(u + 0.36, t, z), p(u - 0.36, t, z), color)
      for (const d of [-0.36, 0.36])
        b.quad(p(l + d, y, -0.42), p(l + d, y, 0.42), p(u + d, t, 0.42), p(u + d, t, -0.42), color)
    }
    if (letter === 'T') {
      bar(0, 2.68, 2.6, 0.64)
      bar(0, 1.18, 0.65, 2.36)
    } else if (letter === 'O') {
      const p = (i: number, inner: number, z: number): Vec => [
        base + Math.cos((i * tau) / 32) * (1.34 - inner),
        2 + Math.sin((i * tau) / 32) * (1.5 - inner),
        126.7 + z,
      ]
      for (let i = 0; i < 32; i++) {
        for (const z of [-0.42, 0.42])
          b.quad(p(i, 0, z), p(i + 1, 0, z), p(i + 1, 0.61, z), p(i, 0.61, z), color)
        for (const d of [0, 0.61])
          b.quad(p(i, d, 0.42), p(i, d, -0.42), p(i + 1, d, -0.42), p(i + 1, d, 0.42), color)
      }
    } else if (letter === 'R') {
      bar(-0.86, 1.5, 0.68, 3)
      bar(-0.27, 2.7, 1.06, 0.6)
      bar(-0.27, 1.4, 1.06, 0.57)
      const arc = (i: number, d: number, z: number): Vec => {
        const theta = (i * Math.PI) / 16 - Math.PI / 2
        return [base + 0.26 + (0.91 - d) * Math.cos(theta), 2.55 + (0.95 - d) * Math.sin(theta), 126.7 + z]
      }
      for (let j = 0; j < 16; j++) {
        for (const z of [-0.42, 0.42])
          b.quad(arc(j, 0, z), arc(j + 1, 0, z), arc(j + 1, 0.6, z), arc(j, 0.6, z), color)
        for (const d of [0, 0.6])
          b.quad(arc(j, d, 0.42), arc(j, d, -0.42), arc(j + 1, d, -0.42), arc(j + 1, d, 0.42), color)
      }
      diagonal(0.95, 0, -0.11, 1.45)
    } else {
      bar(-0.94, 1.5, 0.63, 3)
      bar(0.94, 1.5, 0.63, 3)
      diagonal(0.89, 0, -0.89, 3)
    }
  }
  // A red maple leaf and a four-colour medicine wheel flank the letters.
  const leaf: Point[] = [
    [0, 1.5],
    [0.27, 0.93],
    [0.55, 1.09],
    [0.44, 0.3],
    [0.94, 0.7],
    [0.97, 0.44],
    [1.33, 0.49],
    [1.23, 0.02],
    [1.44, -0.06],
    [0.71, -0.62],
    [0.82, -0.87],
    [0.09, -0.78],
    [0.08, -1.5],
  ]
  const outline = leaf.concat(
    leaf
      .slice(1)
      .reverse()
      .map(([x, y]): Point => [-x, y]),
  )
  const tip = ([x, y]: Point): Vec => [8.03 + x, 2 + y, 127.14]
  const back = ([x, y]: Vec): Vec => [x, y, 126.26]
  function fan(center: Vec, a: Vec, c: Vec, color: number) {
    b.quad(center, a, c, c, color)
    b.quad(back(center), back(c), back(a), back(a), color)
    b.quad(a, back(a), back(c), c, color)
  }
  for (let i = 0; i < outline.length; i++)
    fan([8.03, 2, 127.14], tip(outline[i]), tip(outline[(i + 1) % outline.length]), 0xcb2226)
  const dial = (i: number): Vec => [
    -16.05 + 1.37 * Math.cos(((i - 4) * tau) / 32),
    2 + 1.37 * Math.sin(((i - 4) * tau) / 32),
    127.14,
  ]
  for (let i = 0; i < 32; i++)
    fan(
      [-16.05, 2, 127.14],
      dial(i),
      dial(i + 1),
      [0xffb21b, 0xf9f7ec, 0x18171a, 0xe21318][Math.floor(i / 8)],
    )
  // The acrylic faces glow on both sides. The solid returns around the
  // edges stay unlit, including the counters inside the O's and R.
  for (let i = first; i < b.colors.length; i += 3) {
    if (Math.abs(b.normals[i + 2]) > 0.99) {
      b.tiles[i + 2] = S.letterLight
      const x = b.coords[i]
      if (x > -8.3 && x < -5.6) b.colors[i + 1] = 0.025 + 0.63 * ((x + 5.6) / 2.7) ** 2
    } else {
      for (let j = 0; j < 3; j++) b.colors[i + j] *= 0.42
    }
  }
}

function cityHall(detail: boolean) {
  const b = new Batch()
  b.floor([rect(0, 107, 128, 137)], 0.022, 0xfff2de, S.concrete, 6)
  b.box(0, 3.9, -5, 114, 7.8, 106, 0x394342, S.darkGlass)
  b.box(0, 7.61, -5, 116, 1.36, 108, limestone)
  b.box(0, 8.42, -5, 117, 0.32, 109, ivory)
  for (let i = -11; i <= 11; i++) b.box(i * 5, 3.48, 48.4, 0.54, 7.0, 0.85, 0xbcbbaf)
  for (let i = -4; i <= 4; i++) b.box(i * 4, 3.1, 48.9, 3.6, 5.64, 0.15, 0x314249, S.darkGlass)
  for (const east of [false, true]) cityTower(b, east, detail)
  chamber(b, detail)
  elevatedWalkway(b, detail)
  reflectingPool(b, detail)
  if (detail) {
    torontoLetters(b)
    for (const [x, z] of benches) {
      b.box(x, 0.32, z, 4.8, 0.61, 0.76, limestone)
      b.box(x, 0.676, z, 4.86, 0.14, 0.78, 0x826241)
    }
    for (let i = -28; i <= 28; i++) b.box(i * 1.98, 3.3, 48.1, 0.11, 6.62, 0.27, 0x908f84, S.metal)
    for (const x of [-43, -25, 26, 42]) b.box(x, 8.81, 32, 15, 0.62, 9, 0x5f7b44, S.turf)
  }
  return b
}

export function createCivic(material: Material) {
  const root = new Group()
  for (const [name, origin, make] of [
    ['Union Station', station, union],
    ['Nathan Phillips Square', hall, cityHall],
  ] as const) {
    const levels = new LOD()
    levels.name = name
    levels.position.set(origin.x, 0, origin.z)
    levels.rotation.y = -origin.angle
    for (const detail of [true, false]) {
      const group = new Group()
      const mesh = make(detail).mesh(material, true)
      mesh.name = name
      mesh.userData.bake = detail
      group.add(mesh)
      if (origin === station && detail) {
        const sign = stationSigns()
        if (sign) group.add(sign)
      }
      levels.addLevel(group, detail ? 0 : 440, 0.12)
    }
    root.add(levels)
  }
  return root
}
