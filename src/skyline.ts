import { Color, DoubleSide, Group, type Material, MeshStandardMaterial } from 'three'
import { Batch, Surface, type Vec } from './mesh.ts'

// City of Toronto 3D Massing 2026, 50G South 2, building IDs 2612 and 2681.
// Dimensions are sampled from the survey in local metres, including roof heights.
const tower = { x: -1114.35, z: 696.3, angle: Math.PI + 0.214 }
const dome = { x: -1281.97, z: 806.79, angle: -0.295 }
const tau = 2 * Math.PI
const concrete = 0xbbb3a7
const porcelain = 0xeae9e4
const steel = 0x8f9495
const blue = 0x263843

export function omitSkyline(x: number, z: number, height: number) {
  return (
    Math.hypot(x - tower.x, z - tower.z) < 32 || (Math.hypot(x - dome.x, z - dome.z) < 115 && height < 108)
  )
}

function point(angle: number, x: number, y: number, z = 0): Vec {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [c * x - s * z, y, s * x + c * z]
}

function footprint(origin: typeof tower, path: Vec[]) {
  return path.flatMap(([x, , z]) => {
    const [u, , v] = point(origin.angle, x, 0, z)
    return [origin.x + u, origin.z + v]
  })
}

export const skylineFootprints = [
  footprint(
    tower,
    Array.from({ length: 24 }, (_, i) => point((i * tau) / 24, 27, 0)),
  ),
  footprint(dome, [
    [-109, 0, -105],
    [109, 0, -105],
    [109, 0, 60],
    ...Array.from({ length: 17 }, (_, i) => point(0.6 + (i * (Math.PI - 1.2)) / 16, 106, 0)),
    [-109, 0, 60],
  ]),
]

// On floodlit surfaces UV.x holds the neutral daytime reflectance. The
// two vertex colours interpolate the LED wash in linear space after dark.
function wash(day: number, low: number, high = low) {
  return { day, low, high: new Color(high) }
}
type Flood = ReturnType<typeof wash>
function litQuad(b: Batch, a: Vec, c: Vec, d: Vec, e: Vec, light: Flood) {
  b.quad(a, c, d, e, light.low, Surface.towerLight, 0, 0, light.day)
  light.high.toArray(b.colors, b.colors.length - 9)
  light.high.toArray(b.colors, b.colors.length - 6)
}

// The section profile is [height, radius, colour of the band ending here, material].
type Band = [number, number, (number | Flood)?, number?]
function lathe(batch: Batch, bands: Band[], steps: number) {
  for (let j = 1; j < bands.length; ++j) {
    const [y0, r0] = bands[j - 1]
    const [y1, r1, color = porcelain, surface = Surface.plain] = bands[j]
    for (let i = 0; i < steps; ++i) {
      const a = (i * tau) / steps
      const b = ((i + 1) * tau) / steps
      const p0 = point(a, r0, y0),
        p1 = point(a, r1, y1)
      const p2 = point(b, r1, y1),
        p3 = point(b, r0, y0)
      if (typeof color === 'number') batch.quad(p0, p1, p2, p3, color, surface)
      else litQuad(batch, p0, p1, p2, p3, color)
    }
  }
}

function cnTower() {
  const b = new Batch()
  // Each leg has a flat end and chamfered shoulders. The faces between them
  // stay parallel to the three blue glass elevator tracks as the legs taper.
  const taper = [
    [0, 26.4],
    [33.6, 22.91],
    [66.4, 19.85],
    [110.8, 16.28],
    [133, 14.74],
    [166.4, 12.78],
    [199.7, 11.07],
    [222, 10.18],
    [266.4, 8.86],
    [299, 8.28],
    [333.2, 8.08],
  ]
  for (let i = 0; i < 3; i++) {
    const angle = (i * tau) / 3
    const elevator = angle + Math.PI / 3
    for (let j = 1; j < taper.length; j++) {
      const section = ([y, r]: number[]) =>
        [
          [6.01, -3.5],
          [r - 1.52, -3.5],
          [r, -2.67],
          [r, 2.67],
          [r - 1.52, 3.5],
          [6.01, 3.5],
        ].map(([x, z]) => point(angle, x, y, z))
      const base = section(taper[j - 1])
      const top = section(taper[j])
      for (let k = 0; k < 5; k++) {
        b.quad(
          base[k],
          top[k],
          top[k + 1],
          base[k + 1],
          concrete,
          Surface.concrete,
          (taper[j][0] - taper[j - 1][0]) / 6,
          Math.max(0.5, (taper[j - 1][1] - 6) / 6),
        )
      }
    }
    const panel = (r: number, y: number, z: number) => point(elevator, r, y, z)
    b.quad(
      panel(6.06, 0, -3.5),
      panel(6.06, 334, -3.5),
      panel(6.06, 334, 3.5),
      panel(6.06, 0, 3.5),
      blue,
      Surface.darkGlass,
    )
    for (const z of [-3.3, 0, 3.3]) {
      b.rod(panel(6.18, 0, z), panel(6.18, 334, z), 0.16, 0.16, steel, Surface.metal)
    }
    // A narrow runner follows each elevator channel. Bevels make the
    // luminous track visible even when viewed obliquely from the lake.
    const track = [
      [8.5, 0x501653],
      [38, 0xdb1b63],
      [94, 0x7337c9],
      [167, 0x344eff],
      [190, 0x2b35df],
      [197, 0xe20623],
      [306, 0xc60325],
      [333, 0x99061a],
    ]
    for (let j = 1; j < track.length; j++) {
      const [y0, lower] = track[j - 1]
      const [y1, upper] = track[j]
      const strip = wash(0.23, lower, upper)
      const bevel = wash(0.11, lower, upper)
      litQuad(
        b,
        panel(6.43, y0, -0.23),
        panel(6.43, y1, -0.23),
        panel(6.43, y1, 0.23),
        panel(6.43, y0, 0.23),
        strip,
      )
      for (const s of [-1, 1]) {
        litQuad(
          b,
          panel(6.17, y0, s * 0.33),
          panel(6.17, y1, s * 0.33),
          panel(6.43, y1, s * 0.23),
          panel(6.43, y0, s * 0.23),
          bevel,
        )
      }
    }
    for (let y = 2; y < 333; y += 2.55) {
      b.quad(
        panel(6.15, y, -3.5),
        panel(6.15, y + 0.15, -3.5),
        panel(6.15, y + 0.15, 3.5),
        panel(6.15, y, 3.5),
        steel,
        Surface.metal,
      )
    }
  }

  lathe(
    b,
    [
      [0, 27],
      [3.1, 27, blue, Surface.darkGlass],
      [3.4, 29, steel],
      [4, 29],
      [6.3, 26, concrete],
      [6.8, 26],
      [7, 24, steel],
      [8.4, 15, 0x777670],
      [8.6, 6, 0x494749],
    ],
    48,
  )
  for (let i = 0; i < 54; i++) {
    const a = (i * tau) / 54
    b.rod(point(a, 27, 0), point(a, 27, 3.4), 0.12, 0.12, steel, Surface.metal)
    if (i % 3 === 0) b.rod(point(a, 28, 3.5), point(a, 16, 7.9), 0.15, 0.12, 0x808285, Surface.metal)
  }

  // Radome, braced undercroft, observation decks and the red mechanical band.
  lathe(
    b,
    [
      [332.8, 6],
      [333.2, 18.3, wash(0.105, 0x0c0e24, 0x394489)],
      [333.7, 18.33, steel],
      [334.4, 19.72, wash(0.82, 0x303d82, 0x455acc)],
      [335.3, 20.51, wash(0.82, 0x455acc, 0x93a8ff)],
      [336.4, 21, wash(0.82, 0x93a8ff, 0xe6e8ff)],
      [337.6, 21.18, wash(0.82, 0xe6e8ff, 0xffd9f3)],
      [339.1, 20.9, wash(0.82, 0xffd9f3, 0xfc5281)],
      [340.5, 19.97, wash(0.82, 0xfc5281, 0xe10a2f)],
      [341.5, 18.18, wash(0.82, 0xe10a2f, 0x640416)],
      [342.1, 18.18, 0x797870],
      [345.5, 21.94, 0x87847b],
      [346.2, 21.94, wash(0.82, 0xf31833)],
      [348.3, 21.94, 0x1b2631, Surface.darkGlass],
      [350.1, 21.94, wash(0.82, 0xb40720, 0x59050d)],
      [353.6, 22.7, 0x1e2934, Surface.darkGlass],
      [355.3, 22.7],
      [355.31, 21.6, steel],
      [361.5, 16.25, 0xcac7bb],
      [363.4, 16.25, 0xad231c],
      [363.45, 16.61, 0x797b7c],
      [368.4, 16.61],
      [368.45, 4, 0x818181],
    ],
    64,
  )
  for (let i = 0; i < 60; i++) {
    const a = (i * tau) / 60
    if (i % 3 === 0) {
      b.rod(point(a, 7.7, 328.6), point(a, 17.7, 333.2), 0.2, 0.31, concrete)
      b.rod(point(a, 18.15, 341.85), point(a, 21.83, 345.8), 0.24, 0.24, concrete)
    }
    b.rod(point(a, 21.96, 346.2), point(a, 21.96, 348.3), 0.07, 0.07, steel, Surface.metal, 4)
    b.rod(point(a, 21.96, 350.1), point(a, 22.72, 353.6), 0.07, 0.07, steel, Surface.metal, 4)
    if (i % 2 === 0)
      b.rod(point(a, 22.5, 355.1), point(a, 23.3, 357.2), 0.08, 0.08, steel, Surface.metal, 4)
  }
  lathe(
    b,
    [
      [368.35, 7],
      [383, 5.8, wash(0.45, 0x0d0d24, 0x242062)],
      [396, 5.73, wash(0.45, 0x242062, 0x422e97)],
      [435, 5.53, wash(0.45, 0x422e97, 0x6038ae)],
      [443, 5.49, wash(0.45, 0x6038ae, 0x7556c0)],
      [445.5, 7.77, wash(0.29, 0x604f9a, 0xaf96ff)],
      [447.9, 7.77, blue, Surface.darkGlass],
      [448.4, 7.77, wash(0.82, 0xa29ae7)],
      [452.9, 3.96, wash(0.82, 0x362772, 0x1d152a)],
      [480, 3.96, wash(0.82, 0x5934ad, 0x622880)],
      [490.6, 3.96, wash(0.82, 0x622880, 0x421533)],
      [492.3, 2.89, steel],
      [506.2, 2.89, wash(0.82, 0xea062b, 0x88103b)],
      [508.9, 1.37, steel],
      [527.3, 1.37, wash(0.82, 0xff1345, 0x63103c)],
      [528.8, 1.22, steel],
      [544.1, 1.22, wash(0.82, 0x620622, 0x2a0c1a)],
      [545.6, 0.79, wash(0.29, 0xfd2237)],
      [552.8, 0.79],
      [553.33, 0.3, wash(0.22, 0xff3943)],
    ],
    24,
  )
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    b.box(6.7 * Math.cos(a), 374.9, 6.7 * Math.sin(a), 3.4, 13, 4, 0xd1d1cd, Surface.metal, a)
  }
  for (let y = 457; y < 490; y += 6)
    lathe(
      b,
      [
        [y, 4],
        [y + 0.16, 4, steel],
      ],
      24,
    )
  return b
}

// Stroke the raised lettering on the curved bowl and both track walls without
// loading a font or introducing a decal texture in the headset.
function fascia(b: Batch, project: (x: number, y: number) => Vec) {
  const paths: Record<string, number[][]> = {
    R: [
      [0, 0, 0, 6, 3, 6, 4, 5, 4, 4, 3, 3, 0, 3],
      [1.8, 3, 4, 0],
    ],
    O: [[1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0]],
    G: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3, 2.3, 3]],
    E: [
      [4, 6, 0, 6, 0, 0, 4, 0],
      [0, 3, 3.4, 3],
    ],
    S: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 4, 1, 3, 3, 3, 4, 2, 4, 1, 3, 0, 1, 0, 0, 1]],
    C: [[4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 3, 0, 4, 1]],
    N: [[0, 0, 0, 6, 4, 0, 4, 6]],
    T: [
      [0, 6, 4, 6],
      [2, 6, 2, 0],
    ],
  }
  for (const [index, letter] of Array.from('ROGERS CENTRE').entries()) {
    const pen = (x: number, y: number) => project((index - 6) * 3.4 + (x - 2) * 0.57, y * 0.58)
    for (const path of paths[letter] ?? []) {
      for (let i = 2; i < path.length; i += 2) {
        const [a, c, x, y] = path.slice(i - 2, i + 2)
        const length = Math.hypot(x - a, y - c)
        const u = ((x - a) * 0.51) / length,
          v = ((y - c) * 0.51) / length
        b.quad(
          pen(a - u + v, c - v - u),
          pen(x + u + v, y + v - u),
          pen(x + u - v, y + v + u),
          pen(a - u - v, c - v + u),
          0xbb1b20,
        )
      }
    }
  }
}

function rogersCentre() {
  const b = new Batch()
  const wall = 0xb2ada4
  // The cylindrical bowl projects south of the two straight roof tracks.
  lathe(
    b,
    [
      [0, 104.8],
      [5.4, 104.8, blue, Surface.darkGlass],
      [5.8, 108, steel],
      [6.8, 104.5],
      [7.2, 104.5, wall],
      [29.8, 104.5, 0x324550, Surface.darkGlass],
      [31, 106, wall],
      [37.8, 106, wall],
      [38.3, 106.4, steel],
      [41, 106, wall],
      [42.6, 106, wall],
      [42.6, 100, 0x56595a],
    ],
    96,
  )
  for (let i = 0; i < 72; i++) {
    const a = (i * tau) / 72
    const column = (r: number, y: number, width: number, height: number, depth: number, color: number) =>
      b.box(r * Math.cos(a), y, r * Math.sin(a), depth, height, width, color, Surface.plain, a)
    column(105, 18.3, i % 4 === 0 ? 7 : 0.82, 23, 2.3, wall)
    column(105.5, 34.2, 0.4, 7.8, 1.6, 0x98978f)
    if (i % 4 === 0) column(106.8, 12.7, 2.4, 12.2, 0.4, 0x294586)
    if (i % 2 === 0) column(104.8, 2.7, 0.6, 5.4, 0.8, steel)
  }
  for (let y = 10; y < 30; y += 4.9)
    lathe(
      b,
      [
        [y, 104.9],
        [y + 0.35, 104.9, steel],
      ],
      72,
    )
  b.box(0, 22, -23, 213, 44, 160, wall)
  fascia(b, (x, y) => point(Math.PI / 2 - x / 106.7, 106.7, 33.1 + y))
  for (const side of [-1, 1]) {
    b.box(side * 106.5, 24, -23, 4, 48, 166, wall)
    for (const y of [4, 12, 20, 28, 36]) {
      b.box(side * 108.6, y, -23, 0.4, 5.8, 157, blue, Surface.darkGlass)
      b.box(side * 109, y + 0.2, -23, 0.25, 0.15, 157, steel, Surface.metal)
    }
    for (let i = 0; i <= 12; i++) {
      const z = -104 + i * 13.5
      b.box(side * 108, 24, z, 3.5, 48, i % 4 === 0 ? 6 : 1, wall)
      if (i % 4 !== 0) b.box(side * 110, 12, z, 0.35, 11, 1.8, 0x213975)
    }
    b.box(side * 109, 6.5, -23, 7, 0.8, 165, 0xcacbca)
    b.box(side * 106, 49.2, -23, 5, 2.4, 166, steel, Surface.metal)
    b.box(side * 106, 50.6, -23, 3, 0.7, 166, 0x333736)
    b.box(side * 109.5, 44.5, -23, 1, 5.3, 49, 0x96968f)
    fascia(b, (x, y) => [side * 110.2, 42.7 + y, -23 - side * x])
  }
  b.box(0, 27, -99, 134, 54, 19, porcelain)
  for (let y = 12; y < 54; y += 4.3) b.box(0, y, -108.6, 129, 1.8, 0.4, 0x445261, Surface.darkGlass)
  for (let x = -62; x <= 62; x += 5.8) b.box(x, 33, -108.8, 1, 43, 0.4, porcelain)

  // The end caps are spherical sections, the central sections are separate
  // moving barrel vaults with different clearances and a visible overlap.
  lathe(
    b,
    [
      [42.5, 101],
      [52, 95],
      [65, 83],
      [74, 70],
      [79, 55],
      [82, 40],
      [84, 20],
      [84.3, 0.1],
    ],
    72,
  )
  for (const [z0, z1, maxY] of [
    [-103, -48, 86],
    [-51, 4, 94.3],
    [2, 55, 88.5],
  ]) {
    const vault = (x: number, z: number, depth = 0): Vec => [
      x,
      maxY - (maxY - 49) * (x / 104) ** 2 - depth,
      z,
    ]
    for (let i = 0; i < 48; i++) {
      const x0 = -104 + (i * 208) / 48,
        x1 = -104 + ((i + 1) * 208) / 48
      b.quad(vault(x0, z0), vault(x0, z1), vault(x1, z1), vault(x1, z0), i % 3 ? porcelain : 0xe0e2e3)
      b.quad(vault(x0, z1), vault(x0, z1, 7), vault(x1, z1, 7), vault(x1, z1), 0xb1b5b7)
      b.quad(vault(x0, z0), vault(x1, z0), vault(x1, z0, 7), vault(x0, z0, 7), 0xb1b5b7)
      b.quad(vault(x0, z1, 7), [x0, 40, z1], [x1, 40, z1], vault(x1, z1, 7), 0x787c80)
      b.quad(vault(x0, z0, 7), vault(x1, z0, 7), [x1, 40, z0], [x0, 40, z0], 0x787c80)
      if (i % 3 === 0) b.rod(vault(x0, z0), vault(x0, z1), 0.11, 0.11, 0xc5c9ca, Surface.metal, 4)
    }
  }
  return b
}

export function createSkyline(
  material: Material = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide }),
) {
  const group = new Group()
  for (const [name, batch, origin] of [
    ['CN Tower', cnTower(), tower],
    ['Rogers Centre', rogersCentre(), dome],
  ] as const) {
    const mesh = batch.mesh(material, true)
    mesh.name = name
    mesh.geometry.rotateY(-origin.angle).translate(origin.x, 0, origin.z)
    group.add(mesh)
  }
  return group
}
