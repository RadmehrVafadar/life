import {
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  type Material,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three'
import { timeLabel } from './day.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// Centreline intersection in the City survey. The block frame has its X axis
// along King Street West and its local Z axis down Bay toward Front Street.
const king = -0.289
const q = Math.PI / 2
const centre = [-565.7, 22.5]
const charcoal = 0x171c20
const aluminium = 0xa6acac
const zinc = 0x636c70
const stone = 0xd8c5a4
const marble = 0xc9c6bb
const brass = 0x95784d
const benches = [-13.5, -18.65, -23.8]
const planters = [
  [13, 23],
  [13, 28],
  [20, 13.6],
  [26, 13.6],
  [32, 13.6],
  [38, 13.6],
  [44, 13.6],
]
const flags = [
  [19, 21],
  [23.5, 21],
  [28, 21],
]

function rectangle(x: number, z: number, w: number, d: number) {
  const c = Math.cos(king),
    s = Math.sin(king)
  return [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ].flatMap(([u, v]) => [
    centre[0] + c * (x + u / 2) - s * (z + v / 2),
    centre[1] + s * (x + u / 2) + c * (z + v / 2),
  ])
}
export const financialFootprints = [
  rectangle(-50.6, 40.65, 47.04, 46.8),
  rectangle(-27.5, 95, 38.4, 60.7),
  rectangle(42.95, 67.98, 36.38, 70.66),
  rectangle(-35.9, -10, 53, 1.22),
  rectangle(-10, -41, 1.22, 63.1),
  rectangle(-10, -10, 3.1, 3.1),
  rectangle(10.23, -40, 1.6, 62),
  rectangle(36, -9.84, 53, 1.3),
  ...benches.map((x) => rectangle(x, 13.9, 4, 0.83)),
  ...planters.map(([x, z]) => rectangle(x, z, 1.5, 1.5)),
  ...flags.map(([x, z]) => rectangle(x, z, 0.42, 0.42)),
  rectangle(-32, 13.85, 8.8, 1.09),
  rectangle(-22, 31.5, 0.24, 3.8),
]

// Sign artwork shares one alpha-tested sheet. Keep the clock separate so
// scrubbing time only updates a small display texture.
const art = {
  td: [0, 0, 320, 320],
  bmo: [326, 0, 1040, 320],
  turn: [1704, 0, 320, 320],
  bay: [0, 328, 630, 148],
  king: [640, 328, 780, 148],
  scotia: [0, 484, 2048, 118],
  dominion: [0, 610, 1440, 110],
  trust: [1452, 610, 580, 110],
  flag: [1216, 730, 574, 287],
  stop: [1800, 730, 230, 287],
} as const
type Graphic = keyof typeof art
type Scene = { b: Batch; signs: Batch; display: Batch }

function frame(scene: Scene, x: number, z: number, yaw: number) {
  const { b, signs } = scene
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const p = (u: number, y: number, d: number): Vec => [x + c * u - s * d, y, z + s * u + c * d]
  function box(
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    deep: number,
    color: number,
    tile = 0,
  ) {
    b.box(...p(u, y, d), w, h, deep, color, tile, yaw)
  }
  function panel(
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    color: number,
    tile = 0,
    uw = 1,
    vh = 1,
    U = 0,
    V = 0,
  ) {
    b.quad(
      p(u - w / 2, y - h / 2, d),
      p(u + w / 2, y - h / 2, d),
      p(u + w / 2, y + h / 2, d),
      p(u - w / 2, y + h / 2, d),
      color,
      tile,
      uw,
      vh,
      U,
      V,
    )
  }
  function decal(which: Graphic, u: number, y: number, d: number, w: number, h: number) {
    const [a, v, W, H] = art[which]
    signs.quad(
      p(u - w / 2, y - h / 2, d),
      p(u + w / 2, y - h / 2, d),
      p(u + w / 2, y + h / 2, d),
      p(u - w / 2, y + h / 2, d),
      0xffffff,
      0,
      (W - 4) / 2048,
      (H - 4) / 1024,
      (a + 2) / 2048,
      1 - (v + H - 2) / 1024,
    )
  }
  return { box, panel, decal, p }
}
type Face = ReturnType<typeof frame>

function lobby(f: Face, width: number, bays: number, h: number, finish: number, glass: number) {
  f.panel(width / 2, 1.49, 0, width, 2.98, glass, S.lobby, width / 13, 1)
  f.panel(width / 2, (h + 2.97) / 2, 0, width, h - 2.97, glass, S.glass, width / 10, 0.333)
  for (let i = 0; i <= bays; i++) {
    f.box((width * i) / bays, h / 2, 0.045, 0.122, h, 0.21, finish, S.metal)
  }
  for (const y of [0.13, 2.94, h - 0.06]) f.box(width / 2, y, 0.077, width, 0.14, 0.15, finish, S.metal)
  f.box(width / 2, 2.94, 0.63, 6.3, 0.16, 1.52, finish, S.metal)
  for (const i of [-2, -1, 0, 1, 2]) {
    f.box(width / 2 + i * 1.16, 1.46, 0.105, 0.094, 2.88, 0.18, finish, S.metal)
    if (i !== 0)
      f.box(width / 2 + i * 1.16 - Math.sign(i) * 0.115, 1.16, 0.23, 0.046, 0.83, 0.084, brass, S.metal)
  }
}

function tower(f: Face, w: number, height: number, storeys: number, bright: boolean) {
  const low = bright ? 13.1 : 20.6
  const bays = Math.round(w / (bright ? 2.31 : 2.04))
  const metal = bright ? aluminium : charcoal
  lobby(f, w, Math.round(w / 3), 6.02, metal, bright ? 0xb5ccdb : 0x617079)
  f.panel(w / 2, (low + 6) / 2, 0, w, low - 6, bright ? 0x7e9195 : 0x7d8794, S.glass, bays / 4, 1)
  f.panel(
    w / 2,
    (height + low) / 2,
    0,
    w,
    height - low,
    bright ? 0xb5c7db : 0x8c9aab,
    bright ? S.glass : S.steel,
    bays / 3,
    storeys / 3,
  )
  for (let i = 0; i <= bays; i++) {
    const x = (w * i) / bays
    if (i % 4 === 0 || i === bays) f.box(x, low / 2, 0.115, 0.62, low, 0.52, metal, S.metal)
    else f.box(x, (low + 6) / 2, 0.03, 0.093, low - 6, 0.18, metal, S.metal)
    f.box(x, (low + height) / 2, 0.052, bright ? 0.086 : 0.123, height - low, 0.21, metal, S.metal)
  }
  for (let i = 0; i <= storeys; i++) {
    const y = low + ((height - low) * i) / storeys
    f.panel(w / 2, y, 0.098, w, bright ? 1.21 : 0.39, metal, S.metal)
    if (i % 16 === 0 && !bright) f.box(w / 2, y, 0.09, w, 3.4, 0.45, 0x1a1c21, S.metal)
  }
  f.box(w / 2, height, 0.04, w + 0.12, 0.33, 0.55, metal)
}

function tdCentre(scene: Scene) {
  const { b } = scene
  // Dark steel pavilion and paired curtain walls on the south-west forecourt.
  const sides = [
    frame(scene, -27.08, 17.25, Math.PI),
    frame(scene, -27.08, 64.05, -q),
    frame(scene, -74.12, 64.05, 0),
    frame(scene, -74.12, 17.25, q),
  ]
  for (const [i, f] of sides.entries()) {
    const w = i % 2 === 0 ? 47.04 : 46.8
    f.panel(w / 2, 4.46, 0, w, 8.96, 0x526577, S.glass, 5.33, 1)
    f.panel(w / 2, 1.17, 0.02, w, 2.36, 0x344456, S.lobby, 5, 1)
    f.box(w / 2, 8.89, 0, w + 0.07, 1.59, 0.2, 0x23292d, S.metal)
    for (const h of [0.18, 2.52, 8.11, 9.66])
      f.box(w / 2, h, 0.1, w + 0.16, 0.126, 0.213, charcoal, S.metal)
    for (let j = 0; j <= 16; j++) {
      const u = (w * j) / 16
      f.box(u, 4.88, 0.088, 0.101, 9.75, 0.32, charcoal, S.metal)
      f.box(u, 4.88, 0.231, 0.208, 9.75, 0.055, 0x1f2327, S.metal)
    }
    if (i === 1 || i === 0) {
      const u = i === 1 ? w - 1.48 : w - 1.46
      f.box(u, 3.57, 0.17, 2.09, 2.09, 0.14, 0x173524, S.metal)
      f.decal('td', u, 3.57, 0.256, 2.04, 2.04)
    }
  }
  b.floor([[-74.12, 17.25, -74.12, 64.05, -27.08, 64.05, -27.08, 17.25]], 9.69, 0x484b4a)
  b.floor([[-78, 10.6, -8.85, 10.6, -8.85, 65, -78, 65]], 0.022, 0xe5e4df, S.concrete, 5.3)
  for (let i = 0; i < 3; i++)
    b.strip(-74, 10.66 + i * 0.38, -9.21, 10.66 + i * 0.38, 0.085, 0.031, 0x62635e)
  for (const x of benches) {
    b.box(x, 0.24, 13.9, 3.16, 0.32, 0.65, 0x24282b)
    b.box(x, 0.48, 13.9, 4, 0.31, 0.83, 0x7b8081, S.paint)
  }
  b.box(-32, 0.565, 13.85, 8.82, 1.1, 1.1, 0xaaa8a3, S.concrete)
  b.box(-32, 1.16, 13.85, 8.88, 0.23, 1.15, marble)
  frame(scene, -32, 13.255, Math.PI).decal('dominion', 0, 1.16, 0, 8.74, 0.34)
  b.box(-22, 0.97, 31.5, 0.22, 0.72, 3.83, charcoal)
  for (const z of [29.84, 33.16]) b.box(-22, 0.38, z, 0.16, 0.76, 0.158, charcoal)
  frame(scene, -21.86, 31.5, -q).decal('trust', 0, 0.96, 0, 3.63, 0.65)
  tower(frame(scene, -7.99, 64.76, Math.PI - 0.023), 36.85, 132.6, 29, false)
  tower(frame(scene, -7.22, 121.86, -q - 0.014), 57.11, 132.6, 29, false)
  tower(frame(scene, -59.97, 82.84, Math.PI), 75.18, 222.8, 54, false)
  tower(frame(scene, -59.98, 120.82, -q), 37.99, 222.8, 54, false)
}

function bmo(scene: Scene) {
  const { b, display } = scene
  const corner = [-9.36, -9.42]
  const fronts = [frame(scene, corner[0] - 53, corner[1], 0), frame(scene, corner[0], corner[1], -q)]
  for (const [i, f] of fronts.entries()) {
    const w = i === 0 ? 53 : 64
    lobby(f, w, Math.round(w / 2.4), 6.4, aluminium, 0x97bec2)
    f.panel(w / 2, 12.21, 0, w, 11.64, 0xb4c6cd, S.glass, Math.round(w / 3.7) / 3, 1)
    for (let j = 0; j < 5; j++) {
      const y = [6.65, 8.31, 11.67, 14.94, 17.78][j]
      f.box(w / 2, y, 0.065, w, j === 0 ? 0.91 : 0.279, 0.264, aluminium, S.metal)
    }
    for (let j = 0; j <= 14; j++) f.box((w * j) / 14, 12.25, 0.09, 0.18, 11.43, 0.235, aluminium, S.metal)
    f.box(w / 2, 16.5, 0.091, w, 3.18, 0.24, 0xc5ced0, S.metal)
    f.box(i === 0 ? w - 1.4 : 1.4, 12.23, 0.12, 2.83, 11.6, 0.31, 0xc1cccf, S.metal)
    for (let j = 0; j < 8; j++) f.panel(w / 2, 7.2 + j * 1.51, 0.287, w, 0.039, zinc)
    f.decal('bmo', i === 0 ? w - 10.5 : 10.5, 16.31, 0.368, 10.7, 3.24)
    f.box(w / 2, 6.25, 0.59, w, 0.36, 1.55, 0xc7cdce, S.metal)
    for (let j = 0; j < 19; j++) {
      const u = i === 0 ? w - 4.9 - j * 1.22 : 4.9 + j * 1.22
      f.box(u, 0.52, 0.78, 0.125, 1.06, 0.125, aluminium, S.metal)
    }
  }
  // Stainless steel corner pier with a curved LED information display.
  const P = (r: number, t: number, y: number): Vec => [
    corner[0] + Math.sin(t * q) * r,
    y,
    corner[1] + Math.cos(t * q) * r,
  ]
  for (let j = 0; j < 17; j++) {
    const t = j / 17,
      v = (j + 1) / 17
    b.quad(P(1.24, t, 0), P(1.24, v, 0), P(1.24, v, 6.24), P(1.24, t, 6.24), 0xc7d0ce, S.metal)
    for (const H of [1.1, 2.22, 3.31, 4.07, 6.41, 6.55]) {
      const r = H > 4 ? 1.96 : 1.264
      b.quad(P(r, t, H), P(r, v, H), P(r, v, H + 0.047), P(r, t, H + 0.047), zinc, S.metal)
    }
    b.quad(P(1.24, t, 4.08), P(1.24, v, 4.08), P(1.96, v, 4.08), P(1.96, t, 4.08), zinc, S.metal)
    display.quad(
      P(1.95, t, 4.11),
      P(1.95, v, 4.11),
      P(1.95, v, 6.4),
      P(1.95, t, 6.4),
      0xffffff,
      0,
      1 / 17,
      1,
      t,
      0,
    )
  }
}

function scotia(scene: Scene) {
  const { b } = scene
  const west = frame(scene, 9.42, -76.95, q)
  const south = frame(scene, 9.42, -9.21, 0)
  for (const [i, f] of [west, south].entries()) {
    const w = i === 0 ? 67.74 : 50.79
    f.panel(w / 2, 10.55, 0, w, 21.1, 0xfff2da, S.stone, w / 6, 4)
    f.box(w / 2, 20.98, 0.024, w, 0.33, 0.44, stone)
    f.box(w / 2, 4.02, 0.35, w, 0.26, 0.78, zinc)
    for (let j = 0; j < w / 5 - 1; j++) {
      const u = 3.6 + j * 5.06
      f.box(u, 11, 0.08, 1.01, 19.7, 0.2, stone)
      for (const h of [6.26, 10.14, 14.02, 17.9]) {
        f.box(u + 1.76, h, 0.078, 1.78, 2.4, 0.13, 0x8a7c69)
        f.panel(u + 1.76, h, 0.15, 1.56, 2.19, 0x273338, S.darkGlass)
        f.box(u + 1.76, h, 0.169, 1.6, 0.077, 0.059, brass, S.metal)
      }
    }
    const main = i === 0 ? w - 11.7 : 25.61
    f.box(main, 10.52, 0.122, 9.18, 17.04, 0.21, stone)
    f.panel(main, 10.61, 0.235, 7.11, 14.97, 0x4b6461, S.glass, 1, 1)
    for (let j = -3; j <= 3; j++) f.box(main + j * 1.25, 10.98, 0.26, 0.15, 14.66, 0.12, brass, S.metal)
    for (const j of [-1, 1]) f.box(main + j * 4.21, 11.17, 0.29, 1.25, 15.9, 0.45, marble)
    f.box(main, 19.64, 0.139, 20.94, 2.22, 0.2, stone)
    f.decal('scotia', main, 19.62, 0.251, 19.04, 1.17)
    // The April 2026 survey shows green construction netting above the sidewalk.
    f.panel(w / 2, 1.73, 0.251, w, 3.46, 0x1f3531, S.paint)
    f.panel(w / 2, 4.46, 0.75, w, 1.13, 0x216357, S.paint)
    for (let j = 0; j <= Math.floor(w / 2.8); j++) {
      const u = j * 2.8
      b.rod(f.p(u, 0, 0.84), f.p(u, 5.21, 0.84), 0.028, 0.028, aluminium, S.metal, 4)
      if (u + 2.8 < w) b.rod(f.p(u, 1, 0.84), f.p(u + 2.8, 3.6, 0.84), 0.023, 0.023, aluminium, S.metal, 4)
    }
    for (const h of [1.03, 3.58, 3.83, 5.07]) f.box(w / 2, h, 0.84, w, 0.048, 0.047, aluminium, S.metal)
  }
  for (const [i, f] of [frame(scene, 19.22, -61.25, q), frame(scene, 19.22, -10.39, 0)].entries()) {
    const w = i === 0 ? 50.86 : 36.43,
      n = i === 0 ? 17 : 12
    f.panel(w / 2, 45.3, 0, w, 49.1, 0xb6956a, 25, n / 3, 4)
    for (let j = 0; j <= n; j++) f.box((j * w) / n, 45.32, 0.09, 0.74, 49.08, 0.44, stone)
    f.box(w / 2, 69.83, 0.03, w, 0.41, 0.47, marble)
  }
  for (const [x, z] of [
    [8.41, -10.08],
    [13, -8.2],
    [20, -8.15],
    [8.39, -19.35],
  ]) {
    for (let j = 0; j < 6; j++)
      b.rod(
        [x, 0.18 * j, z],
        [x, 0.18 * (j + 1), z],
        0.31 - 0.012 * j,
        0.296 - 0.012 * j,
        j === 2 || j === 4 ? 0xe5dfcf : 0xee581e,
        S.paint,
        8,
      )
  }
}

function commerceCourt(scene: Scene) {
  const { b, signs } = scene
  tower(frame(scene, 61.37, 32.65, Math.PI), 36.72, 238.9, 56, true)
  tower(frame(scene, 24.65, 32.65, q), 71.19, 238.9, 56, true)
  b.floor(
    [[9, 8.3, 60.5, 8.3, 60.5, 32.5, 24.61, 32.5, 24.61, 68, 9, 68]],
    0.024,
    0xf9f9ec,
    S.concrete,
    5.92,
  )
  for (const x of [17.5, 22.5, 36.2]) b.strip(x, 8.75, x, 32.5, 0.44, 0.029, zinc)
  for (const [x, z] of planters) {
    b.box(x, 0.45, z, 1.5, 0.84, 1.5, 0xa3a297, S.paint)
    b.box(x, 0.876, z, 1.4, 0.048, 1.4, 0x42432c)
    b.rod([x, 0.88, z], [x, 2.45, z], 0.42, 0.036, 0x486239, S.turf, 8)
    for (let j = 0; j < 16; j++) {
      const u = x + 0.58 * Math.cos(j * 0.3927),
        v = z + 0.58 * Math.sin(j * 0.3927)
      b.rod(
        [u, 0.84, v],
        [u, 1.12 + 0.09 * Math.cos(j * 2.3), v],
        0.178,
        0.069,
        j % 5 === 0 ? 0xf3c846 : 0x83a344,
        S.turf,
        4,
      )
    }
  }
  for (const [i, [x, z]] of flags.entries()) {
    const y = i === 1 ? 18.5 : 17.6
    b.rod([x, 0.06, z], [x, y, z], 0.118, 0.064, zinc, S.metal, 9)
    b.rod([x, 0.05, z], [x, 1.48, z], 0.21, 0.16, aluminium, S.metal)
    b.rod([x, y, z], [x, y + 0.18, z], 0.121, 0.047, brass, S.metal)
    const wave = (t: number, v: number): Vec => [
      x - 3.14 * t,
      y - 0.29 - 0.69 * t + 0.16 * Math.sin(t * 9) - v * 1.52,
      z + 0.37 * Math.sin(t * 7) + t * 0.32,
    ]
    for (let j = 0; j < 15; j++) {
      const t = j / 15,
        u = (j + 1) / 15
      if (i === 1) {
        const [a, v, w, h] = art.flag
        signs.quad(
          wave(u, 1),
          wave(t, 1),
          wave(t, 0),
          wave(u, 0),
          0xffffff,
          0,
          (w - 4) / 2048 / 15,
          (h - 4) / 1024,
          (a + 2 + (1 - u) * (w - 4)) / 2048,
          1 - (v + h - 2) / 1024,
        )
      } else {
        const color = i === 0 ? 0xb42626 : 0x294a87
        b.quad(wave(t, 1), wave(u, 1), wave(u, 0), wave(t, 0), color, S.paint)
        b.quad(wave(u, 1), wave(t, 1), wave(t, 0), wave(u, 0), color, S.paint)
      }
    }
  }
}

function street(scene: Scene) {
  const { b } = scene
  // Surveyed signal masts are provided by fixtures.ts. Attach blades to the
  // existing arms above the crossing instead of drawing a second set of lights.
  for (const [x, z] of [
    [-6.42, -13.49],
    [7.13, -12.07],
    [-6.6, 14.83],
    [7.4, 14.41],
    [-13.87, -7.04],
    [-14.46, 6.86],
    [14.8, -6.97],
    [13.46, 7.03],
  ]) {
    const kingSign = Math.abs(z) > Math.abs(x)
    const yaw = kingSign ? (z < 0 ? 0 : Math.PI) : x < 0 ? -q : q
    const dir = Math.sign(x * z) * (kingSign ? 1 : -1)
    const f = frame(scene, x, z, yaw)
    const width = kingSign ? 2.36 : 1.86
    const mid = dir * (3.24 - width / 2)
    f.box(mid, 5.25, 0, width, 0.48, 0.063, zinc, S.metal)
    f.decal(kingSign ? 'king' : 'bay', mid, 5.25, 0.042, width, 0.48)
    f.box(dir * 3.61, 5.19, 0, 0.565, 0.764, 0.059, zinc, S.metal)
    f.decal('turn', dir * 3.61, 5.19, 0.039, 0.565, 0.764)
    for (const shift of [-0.66, 0.66]) f.box(mid + shift, 5.55, 0, 0.05, 0.33, 0.044, zinc, S.metal)
    const small = frame(scene, x, z, yaw + dir * q)
    small.box(dir * 0.59, 3.71, 0, 1.3, 0.33, 0.08, zinc)
    small.decal(kingSign ? 'bay' : 'king', dir * 0.59, 3.71, 0.051, 1.3, 0.33)
    f.decal('stop', 0, 2.08, 0.159, 0.42, 0.565)
  }
  for (const [x, z, X, Z] of [
    [-39.12, -7.04, -39.65, 6.68],
    [-13.87, -7.04, -14.46, 6.86],
    [14.8, -6.97, 13.46, 7.03],
    [50.4, -6.71, 49.75, 7.07],
    [-6.42, -13.49, 7.4, 14.41],
    [-6.6, 14.83, 7.13, -12.07],
  ]) {
    const p = (t: number): Vec => [x + t * (X - x), 6.89 - 2.42 * t * (1 - t), z + t * (Z - z)]
    for (let j = 0; j < 6; j++) b.rod(p(j / 6), p((j + 1) / 6), 0.015, 0.015, charcoal, S.metal, 3)
  }
  const spans = [-81, -39.4, -14.17, 14.1, 50.1, 86.1]
  for (const z of [-1.55, 1.55]) {
    for (let i = 0; i < spans.length - 1; i++) {
      const x = spans[i],
        length = spans[i + 1] - x
      const p = (t: number): Vec => [
        x + t * length,
        6.04 - 0.94 * t * (1 - t),
        z - 0.004 * (x + t * length),
      ]
      for (let j = 0; j < 5; j++) b.rod(p(j / 5), p((j + 1) / 5), 0.018, 0.018, 0x514633, S.metal, 3)
      b.rod(p(0), [x, 6.38, z - 0.004 * x], 0.016, 0.016, charcoal, 0, 3)
    }
  }
}

function graphics(signs: Batch) {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const cream = '#f7f4e9',
    blue = '#144695',
    red = '#c92124'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  function text(key: Graphic, str: string, font: string, ink: string, background?: string) {
    if (!ctx) return
    const [x, y, w, h] = art[key]
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(x, y, w, h)
      if (key === 'bay' || key === 'king') {
        ctx.strokeStyle = cream
        ctx.lineWidth = 7
        ctx.strokeRect(x + 5, y + 5, w - 10, h - 10)
      }
    }
    ctx.font = font
    ctx.fillStyle = ink
    ctx.fillText(str, x + w / 2, y + h * 0.54, w * 0.96)
  }
  ctx.fillStyle = '#16843e'
  ctx.fillRect(0, 0, 320, 320)
  ctx.fillStyle = cream
  ctx.fill(
    new Path2D(
      'M34 64H203Q283 64 283 158Q283 254 204 254H149V122H183V223H203Q247 223 247 158Q247 96 203 96H131V254H96V96H34Z',
    ),
  )
  ctx.fillStyle = '#0045a7'
  ctx.font = 'bold 285px Georgia,serif'
  ctx.fillText('BMO', 672, 176, 678)
  ctx.fillStyle = red
  ctx.beginPath()
  ctx.arc(1194, 159, 155, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = cream
  ctx.fill(
    new Path2D(
      'M1080 205V115L1138 172 1194 115 1251 172 1308 115V205H1080Z M1093 194H1295L1251 152 1194 209 1138 152Z',
    ),
    'evenodd',
  )
  ctx.fillStyle = cream
  ctx.fillRect(1704, 0, 320, 320)
  ctx.fillStyle = '#15191c'
  ctx.fill(new Path2D('M1926 209H1892V117H1830V149L1772 99L1830 48V81H1926Z'))
  ctx.lineWidth = 17
  ctx.strokeStyle = red
  ctx.beginPath()
  ctx.arc(1864, 118, 103, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(1791, 46)
  ctx.lineTo(1937, 193)
  ctx.stroke()
  ctx.fillStyle = '#16181b'
  ctx.fillRect(1704, 235, 320, 85)
  ctx.fillStyle = cream
  ctx.font = 'bold 33px Arial'
  ctx.fillText('TTC VEHICLES', 1864, 260)
  ctx.fillText('EXCEPTED', 1864, 299)
  text('king', 'King St W', 'bold 108px Arial', cream, blue)
  text('bay', 'Bay St', 'bold 110px Arial', cream, blue)
  text('scotia', 'T H E    B A N K    O F    N O V A    S C O T I A', '104px Georgia,serif', '#584838')
  text('dominion', 'T H E   T O R O N T O   D O M I N I O N   B A N K', 'bold 82px Arial', '#343838')
  text('trust', 'TD   Canada Trust', 'bold 64px Georgia,serif', cream, '#1b2c27')
  text('stop', 'TTC', 'bold 86px Arial', cream, red)
  ctx.save()
  ctx.translate(1216, 730)
  ctx.scale(2.05, 2.05)
  ctx.fillStyle = cream
  ctx.fillRect(0, 0, 280, 140)
  ctx.fillStyle = red
  ctx.fillRect(0, 0, 70, 140)
  ctx.fillRect(210, 0, 70, 140)
  ctx.fill(
    new Path2D(
      'M140 10 L151 33 164 26 159 60 176 43 177 55 198 52 190 72 198 77 171 98 175 107 144 103 143 126 137 126 136 103 105 107 109 98 81 77 89 72 81 52 103 55 104 43 121 60 116 26 129 33 Z',
    ),
  )
  ctx.restore()
  const mesh = canvasMesh(canvas, signs)
  mesh.name = 'King and Bay street blades and signs'
  return mesh
}

function canvasMesh(canvas: HTMLCanvasElement, signs: Batch) {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const mesh = signs.mesh(new MeshBasicMaterial({ map: texture, alphaTest: 0.35, side: DoubleSide }))
  mesh.geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      signs.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  return mesh
}
function clock(display: Batch, hour?: () => number) {
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const mesh = canvasMesh(canvas, display)
  mesh.name = 'First Canadian Place clock'
  const time = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
  let last = ''
  const update = () => {
    const now = Date.now()
    const label = hour ? timeLabel(hour()) : time.format(now).toUpperCase()
    if (last === label) return
    last = label
    ctx.fillStyle = '#0a49bb'
    ctx.fillRect(0, 0, 384, 256)
    ctx.fillStyle = '#f7f4e9'
    ctx.font = 'bold 57px Arial'
    ctx.fillText(label, 192, 85, 310)
    ctx.font = '25px Arial'
    ctx.fillText(day.format(now).toUpperCase(), 192, 157, 317)
    ctx.fillStyle = '#081730'
    ctx.fillRect(0, 212, 384, 44)
    ctx.fillStyle = '#f7f4e9'
    ctx.font = 'bold 18px Arial'
    ctx.fillText('BMO   •   FIRST CANADIAN PLACE', 192, 235)
    if (mesh.material.map) mesh.material.map.needsUpdate = true
  }
  update()
  mesh.onBeforeRender = update
  return mesh
}

export function createFinancial(material: Material, hour?: () => number) {
  const group = new Group()
  group.name = 'King and Bay'
  group.position.set(centre[0], 0, centre[1])
  group.rotation.y = -king
  const scene = { b: new Batch(), signs: new Batch(), display: new Batch() }
  tdCentre(scene)
  bmo(scene)
  commerceCourt(scene)
  scotia(scene)
  street(scene)
  const mesh = scene.b.mesh(material, true)
  mesh.name = 'Financial District towers and plaza'
  group.add(mesh)
  const labels = graphics(scene.signs)
  if (labels) group.add(labels)
  const ticker = clock(scene.display, hour)
  if (ticker) group.add(ticker)
  return group
}
