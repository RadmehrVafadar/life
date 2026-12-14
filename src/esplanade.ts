import * as T from 'three'
import { soffitHeight } from './arcade.ts'
import { type Point, random } from './geo.ts'
import { frame } from './kerb.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// The rounded corner and the inset ground floor are different survey outlines.
// Positive depth goes into the building, negative depth towards the sidewalk.
function face(x: number, z: number, u: number, v: number) {
  const angle = Math.atan2(v - z, u - x)
  const at = frame(x, z, angle)
  const plan = (m: number, d: number): Point => {
    const [a, , b] = at(m, 0, d)
    return [a, b]
  }
  const length = Math.hypot(u - x, v - z)
  return { angle, at, plan, length }
}
type Face = ReturnType<typeof face>
const edge = face(14.5, 173.5, 26.3, 165.7)
const inset = face(15.6, 175.1, 27.2, 167.3)
const entrance = face(11.3, 180.2, 15.6, 175.1)
const wing = face(27.9, 168.2, 58.2, 147.9)
const utility = face(7.86, 184.34, 7.56, 183.38)
const silver = 0xafb0a9
const charcoal = 0x343a3a
const columns: Point[] = [
  [10.16, 179.84],
  [11.43, 177],
  ...[0.89, 4.87, 8.86, 13.16].map((u) => edge.plan(u, 0.51)),
]
const planters = [7, 14.8, 24, 32.6].map((u) => wing.plan(u, -0.45))
const rails = [
  [0.13, -0.445],
  [5.07, -0.185],
]
const railWidth = 1.42

// Outer shoe and inner ledger at each change in bearing of the staging.
// The steel X bracing stays above the clear opening, even at the turn.
const staging = [
  [9.36, 186.39, 11.11, 185.83],
  [8.58, 184.21, 10.5, 183.63],
  [7.94, 182, 9.77, 181.43],
  [8.3, 179.65, 10.71, 180.34],
  [9.21, 177.94, 11.55, 179.52],
  [11.03, 176.39, 12.51, 178.47],
  [12.97, 175.06, 14.17, 176.57],
  [14.91, 173.62, 15.71, 174.87],
  [16.95, 172.26, 17.73, 173.48],
  [19.03, 170.86, 19.78, 172.04],
  [20.99, 169.57, 21.77, 170.74],
]
const disc = ([x, z]: Point, r: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4
    return [x + r * Math.cos(a), z + r * Math.sin(a)]
  }).flat()
export const esplanadeObstacles: number[][] = [
  ...columns.map((p) => disc(p, 0.304)),
  ...planters.map((p) => disc(p, 0.374)),
  ...staging.map(([x, z]) => disc([x, z], 0.143)),
  [-1, 1].flatMap((k) => [...utility.plan(0.45 * k, -0.261 * k), ...utility.plan(0.45 * k, 0.261 * k)]),
  ...rails.map(([u, d]) => [
    ...entrance.plan(u, d - 0.108),
    ...entrance.plan(u + railWidth, d - 0.108),
    ...entrance.plan(u + railWidth, d + 0.108),
    ...entrance.plan(u, d + 0.108),
  ]),
]

function glazing(b: Batch, wall: Face, start: number, end: number, count: number, foyer = false) {
  const { at, angle } = wall
  const gap = (end - start) / count
  const box = (
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    t: number,
    col: number,
    k: number = S.metal,
  ) => b.box(...at(u, y, d), w, h, t, col, k, angle)
  const middle = (start + end) / 2
  const width = end - start
  // Grey-green privacy panels below a darker, reflective clerestory.
  for (let i = 0; i < count; i++) {
    const l = start + gap * i,
      r = l + gap,
      m = (l + r) / 2
    const door = foyer && (i === 1 || i === 2)
    function pane(a: number, h: number, col: number, k: number) {
      b.quad(at(r, a, -0.05), at(l, a, -0.05), at(l, h, -0.05), at(r, h, -0.05), col, k)
    }
    pane(0.11, 2.29, door ? 0x182625 : [0xa3b5b5, 0x97acad, 0xa4b9bb][i % 3], door ? S.darkGlass : S.metal)
    pane(2.29, 4.08, i % 3 === 0 ? 0x273431 : 0x1b2827, S.darkGlass)
    if (door) {
      const hand = i === 1 ? r - 0.14 : l + 0.14
      box(hand, 1.22, -0.174, 0.037, 0.56, 0.067, silver)
      box(m, 1.13, -0.109, gap, 0.072, 0.077, charcoal)
    } else {
      b.quad(at(r, 1.44, -0.06), at(l, 1.44, -0.06), at(l, 1.49, -0.06), at(r, 1.49, -0.06), 0x545c5a)
    }
    if (i % 5 === 1 || i === count - 1) {
      // Recessed fluorescent bars visible through the upper clear panes.
      const y = 3.68 - 0.082 * (i % 3)
      b.quad(
        at(r - 0.17, y, -0.065),
        at(l + 0.24, y, -0.065),
        at(l + 0.24, y + 0.059, -0.065),
        at(r - 0.17, y + 0.059, -0.065),
        0xd5ca9f,
        S.lamp,
      )
    }
  }
  for (let i = 0; i <= count; i++)
    box(start + gap * i, 2.098, -0.088, 0.063, 4.12, 0.127, i % 3 === 0 ? 0x747776 : 0x969991)
  for (const [y, h, col] of [
    [0.083, 0.142, 0x7a766f],
    [2.29, 0.084, 0x939694],
    [4.118, 0.132, 0x737472],
    [4.32, 0.216, 0x474a47],
  ])
    box(middle, y, -0.09, width + 0.08, h, 0.135, col)
}

function colonnade(b: Batch) {
  for (const [x, z] of columns) {
    const pillar = (low: number, high: number, r: number, t: number, color: number) =>
      b.rod([x, low, z], [x, high, z], r, t, color, S.plain, 14)
    const start = b.colors.length
    pillar(0, 0.24, 0.306, 0.306, 0x90877c)
    pillar(0.24, 0.279, 0.306, 0.272, 0xb0a898)
    pillar(0.279, 4.18, 0.272, 0.272, 0xe0d6bd)
    pillar(4.18, soffitHeight, 0.272, 0.321, 0xb7ad9a)
    for (let i = start; i < b.colors.length; i += 3) {
      const light = 0.72 - 0.18 * b.normals[i] - 0.2 * b.normals[i + 2]
      for (let j = 0; j < 3; j++) b.colors[i + j] *= light
    }
  }
  glazing(b, entrance, 0.086, entrance.length - 0.06, 4, true)
  glazing(b, inset, 0.24, inset.length - 0.34, 9)
  for (const [a, c, n] of [
    [0.27, 11.21, 7],
    [12.84, 23.73, 7],
    [25.23, 36.08, 7],
  ])
    glazing(b, wing, a, c, n)
  for (const u of [12.03, 24.52]) {
    b.box(...wing.at(u, 2.72, -0.122), 0.295, 0.139, 0.233, charcoal, S.metal, wing.angle)
    b.box(...wing.at(u, 2.638, -0.144), 0.197, 0.046, 0.179, 0xf1dfbf, S.lamp, wing.angle)
  }
  // Two low granite retaining walls and black steel return rails flank the doors.
  const { at, angle } = entrance
  b.box(...at(entrance.length / 2, -0.032, -0.188), entrance.length, 0.11, 0.429, 0xafa599, S.plain, angle)
  for (const [u, d] of rails) {
    b.box(...at(u + railWidth / 2, 0.215, d), railWidth, 0.43, 0.216, 0x908a82, S.plain, angle)
    b.box(...at(u + railWidth / 2, 0.44, d), railWidth + 0.052, 0.075, 0.249, 0xb0a598, S.plain, angle)
    for (let k = 0; k <= 9; k++) {
      const m = u + 0.055 + 0.145 * k
      b.rod(at(m, 0.45, d), at(m, 1.167, d), 0.014, 0.014, charcoal, S.metal, 4)
    }
    for (const y of [0.62, 1.17])
      b.rod(at(u, y, d), at(u + railWidth, y, d), 0.031, 0.031, charcoal, S.metal, 6)
  }
  const rng = random(147)
  for (const [x, z] of planters) {
    b.rod([x, 0, z], [x, 0.757, z], 0.218, 0.374, 0x333532, S.plain, 10)
    b.rod([x, 0.748, z], [x, 0.814, z], 0.392, 0.392, 0x282b27, S.plain, 10)
    b.rod([x, 0.794, z], [x, 1.93, z], 0.36, 0.08, 0x3e4b27, S.turf, 9)
    for (let i = 0; i < 62; i++) {
      const a = 2.4 * i,
        h = rng()
      const r = 0.41 - 0.29 * h + 0.084 * rng(),
        y = 0.708 + 1.14 * h
      const u = x + r * Math.cos(a),
        v = z + r * Math.sin(a)
      const p: Vec = [u - 0.071 * Math.cos(a), y + 0.19 + 0.136 * rng(), v - 0.071 * Math.sin(a)]
      b.quad(
        [u - 0.135 * Math.sin(a), y, v + 0.135 * Math.cos(a)],
        [u + 0.135 * Math.sin(a), y, v - 0.135 * Math.cos(a)],
        p,
        p,
        i % 4 === 0 ? 0x82844b : 0x4a5b30,
      )
    }
  }
}

function textured(b: Batch, material: T.MeshStandardMaterial, name: string) {
  const mesh = b.mesh(material)
  mesh.name = name
  mesh.geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      b.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  mesh.receiveShadow = true
  return mesh
}

function scaffold(b: Batch) {
  const net = new Batch()
  const base = 3.29
  for (const [i, [x, z, backX, backZ]] of staging.entries()) {
    const pole = (y: number): Vec => [x, y, z]
    b.box(x, 0.038, z, 0.32, 0.074, 0.296, 0xa77d54)
    b.box(x, 0.098, z, 0.202, 0.046, 0.194, 0x787775, S.metal)
    b.rod(pole(0.112), pole(4.613), 0.029, 0.029, silver, S.metal, 6)
    for (const y of [0.296, 2.45, base, 3.87, 4.4])
      b.rod(pole(y - 0.036), pole(y + 0.038), 0.057, 0.057, 0x777a76, S.metal, 5)
    b.rod(pole(1.568), pole(1.651), 0.034, 0.034, i % 2 ? 0xff7020 : 0xc7c7bc, S.plain, 6)
    b.rod(pole(base - 0.083), [backX, base - 0.083, backZ], 0.056, 0.056, silver, S.metal, 6)
    b.rod(pole(2.45), [(x + backX) / 2, base - 0.1, (z + backZ) / 2], 0.023, 0.023, silver, S.metal, 5)
    if (i === 0) continue
    const [a, c, bx, bz] = staging[i - 1]
    const outer = face(a, c, x, z)
    const { length, at } = outer
    const strut = (u: number, v: number, r: number, d = 0) =>
      b.rod(at(0, u, d), at(length, v, d), r, r, silver, S.metal, 5)
    for (const h of [2.458, base - 0.105, 3.865, 4.41]) strut(h, h, 0.025, -0.027)
    strut(2.45, base - 0.064, 0.019)
    strut(base - 0.064, 2.45, 0.019)
    b.rod([bx, base - 0.071, bz], [backX, base - 0.071, backZ], 0.029, 0.029, charcoal, S.metal, 5)
    const trim = (h: number, w: number, col: number) =>
      b.box(...at(length / 2, h), length, 0.062, w, col, S.plain, outer.angle)
    trim(base, 0.183, 0x846649)
    trim(base + 0.06, 0.133, 0xb7916e)
    if (i % 2)
      b.box(...at(length / 2, base - 0.145, 0.61), 1.274, 0.053, 0.116, 0xe1dfc9, S.lamp, outer.angle)
    // Individual boards on the underside of the protective roof.
    const deck = (s: number, t: number): Vec => [
      a + (x - a) * s + ((bx - a) * (1 - s) + (backX - x) * s) * t,
      base - 0.008,
      c + (z - c) * s + ((bz - c) * (1 - s) + (backZ - z) * s) * t,
    ]
    for (let j = 0; j < 6; j++) {
      const l = j / 6,
        r = (j + 1) / 6
      b.quad(deck(0, l), deck(1, l), deck(1, r), deck(0, r), j % 2 ? 0x7e7668 : 0x918777)
    }
    // Sag only between ties. The alpha texture is mip-filtered so the
    // orange mesh resolves as a veil at distance without crawling in VR.
    const knot = (j: number, h: number) => {
      const slack = Math.sin((Math.PI * j) / 6)
      return at(
        (length * j) / 6,
        h - slack * (0.042 + 0.03 * Math.sin(i)),
        0.041 + slack * (0.072 + 0.024 * Math.sin(4 * j)),
      )
    }
    for (let j = 0; j < 6; j++)
      net.quad(
        knot(j + 1, base),
        knot(j, base),
        knot(j, 4.39),
        knot(j + 1, 4.39),
        0xffffff,
        0,
        length / 0.264,
        23,
      )
  }
  const pixels = new Uint8Array(8 * 8 * 4)
  for (let i = 0; i < 64; i++) pixels.set([255, 255, 255, i % 8 < 2 || i < 16 ? 255 : 101], 4 * i)
  const map = new T.DataTexture(pixels, 8, 8)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const material = new T.MeshStandardMaterial({
    map,
    color: 0xfd642c,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    roughness: 0.96,
  })
  material.forceSinglePass = true
  return textured(net, material, 'Orange safety mesh')
}

function paintedCabinet(b: Batch) {
  const { at, angle } = utility
  b.box(...at(0, 0.924), 0.883, 1.847, 0.502, 0x586768, S.metal, angle)
  b.box(...at(0, 1.857), 0.925, 0.084, 0.536, 0x70827b, S.metal, angle)
  b.box(...at(0, 0.047), 0.926, 0.094, 0.552, 0x676567, S.plain, angle)
  const art = new Batch()
  for (const side of [1, -1]) {
    const l = 0.446 * side,
      t = 0.256 * side
    art.quad(at(l, 0.087, -t), at(-l, 0.087, -t), at(-l, 1.831, -t), at(l, 1.831, -t), 0xffffff)
    art.quad(at(-l, 0.087, -t), at(-l, 0.087, t), at(-l, 1.831, t), at(-l, 1.831, -t), 0xffffff)
  }
  // An original wrap of layered waves and wildflowers in the colours of
  // the street cabinet by the Church traffic pole. No photographic texture.
  const palette = [
    0xe0ac48, 0xcc4d51, 0x297887, 0x328d9e, 0x6dad9b, 0x37507a, 0xe18488, 0xeb9f57, 0x32666d, 0xdb4842,
    0xf0ad44, 0xcf745e, 0xd68963, 0x764c79, 0xf89368, 0x32645c,
  ]
  const pixels = new Uint8Array(96 * 192 * 4)
  const rng = random(716)
  for (let j = 0; j < 192; j++)
    for (let i = 0; i < 96; i++) {
      const u = i / 96,
        v = j / 192
      const wave = v + 0.034 * Math.sin(6 * u + v * 12) + 0.018 * Math.cos(11 * u - v * 7) + 0.006 * rng()
      const band = wave * 16
      let color = palette[Math.min(15, Math.max(0, Math.floor(band)))]
      if (band % 1 < 0.107 || rng() < 0.018) color = 0x314753
      for (const [x, y, r, col] of [
        [0.24, 0.29, 0.31, 0xe07888],
        [0.56, 0.34, 0.238, 0x59bbcd],
        [0.85, 0.236, 0.202, 0xbc6087],
      ]) {
        const dx = u - x,
          dy = 2 * (v - y),
          a = Math.atan2(dy, dx)
        const d = Math.hypot(dx, dy) / r
        if (d < 0.71 + 0.29 * Math.sin(a * 6)) color = d < 0.19 ? 0xeab653 : col
      }
      const fade = 0.84 + 0.16 * rng()
      pixels.set(
        [(color >> 16) * fade, ((color >> 8) & 255) * fade, (color & 255) * fade, 255],
        4 * (j * 96 + i),
      )
    }
  const map = new T.DataTexture(pixels, 96, 192)
  map.colorSpace = T.SRGBColorSpace
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return textured(art, new T.MeshStandardMaterial({ map, roughness: 0.77 }), 'Painted traffic cabinet')
}

export function createEsplanade(material: T.Material) {
  const group = new T.Group()
  group.name = '1 Church Street arcade'
  const b = new Batch()
  colonnade(b)
  const net = scaffold(b)
  const cabinet = paintedCabinet(b)
  const mesh = b.mesh(material, true)
  mesh.name = 'Columns, guard rails and residential frontage'
  group.add(mesh, cabinet, net)
  return group
}
