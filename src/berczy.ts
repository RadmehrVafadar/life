import { Group, type Material } from 'three'
import { inside, random, type Point } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// The park plan is expressed along Wellington, from the north-west corner
// of the City's park parcel. The satellite/plaza alignment is independent
// of the trail centrelines, which run through the new paved court.
const azimuth = Math.atan2(-31.8, 105)
function park(u: number, v: number): Point {
  const a = Math.cos(azimuth),
    b = Math.sin(azimuth)
  return [-209.2 + a * u - b * v, 85 + b * u + a * v]
}
const tau = Math.PI * 2
const fountain: Point = [-156.46, 95.55]
const polar = (r: number, y: number, t: number): Vec => [
  fountain[0] + Math.cos(t) * r,
  y,
  fountain[1] + Math.sin(t) * r,
]
const circle = (r: number, n: number = 52) =>
  Array.from({ length: n }, (_, i) => {
    const [x, , z] = polar(r, 0, (i * tau) / n)
    return [x, z]
  }).flat()
const seats = [
  [33, 24, -0.81],
  [30.5, 26.6, -0.81],
  [28, 29.2, -0.81],
  [25.6, 31.8, -0.81],
  [39.5, 16.8, -0.81],
  [38.5, 10.2, 0.178],
  [35.1, 9.6, 0.178],
  [31.7, 9, 0.178],
  [50.3, 12.4, 0.159],
  [54.1, 13, 0.159],
  [57.9, 13.6, 0.159],
  [62.4, 14.6, 0.159],
  [71, 15.3, 0.164],
  [74, 15.85, 0.164],
  [96.2, 9.8, 2.587],
  [99.3, 7.9, 2.587],
  [4.1, 21, -1.57],
  [4.1, 24.7, -1.57],
].map(([u, v, t]) => ({ centre: park(u, v), angle: azimuth + t }))
function seatRing({ centre: [x, z], angle }: (typeof seats)[number]) {
  const a = Math.cos(angle),
    b = Math.sin(angle)
  return [
    [-1.31, -0.34],
    [1.31, -0.34],
    [1.31, 0.34],
    [-1.31, 0.34],
  ].flatMap(([u, v]) => [x + u * a - v * b, z + u * b + v * a])
}
const largeDogs = [0.4, 2.05, 3.78, 5.33]
const treeWell: Point = [-140.3, 83.2]
const wellRing = Array.from({ length: 28 }, (_, i) => {
  const t = (i * tau) / 28
  return [treeWell[0] + Math.cos(t) * 3.12, treeWell[1] + Math.sin(t) * 3.12]
}).flat()
export const berczyObstacles = [
  circle(5.15, 32),
  ...seats.map(seatRing),
  wellRing,
  ...largeDogs.map((t) => {
    const [x, , z] = polar(5.63, 0, t)
    return [x - 0.3, z - 0.3, x + 0.3, z - 0.3, x + 0.3, z + 0.3, x - 0.3, z + 0.3]
  }),
]
// Young perimeter plantings not represented by the larger City canopy survey.
export const berczyTrees: [number, number, number][] = [
  [8, 4, 7.8],
  [16, 3.7, 6.2],
  [24.5, 3.6, 7],
  [34, 3.4, 6.3],
  [44, 3.7, 6.1],
  [63, 3.6, 6.4],
  [72, 3.4, 6.6],
  [81, 3.1, 6.3],
  [4, 14.5, 11.2],
  [6, 33, 11.5],
  [22, 38.8, 7],
  [30, 36.4, 6.3],
  [37, 34.2, 7.9],
  [55, 29.3, 6.5],
  [63, 26.4, 7.6],
  [72.5, 23.8, 6.3],
  [81, 21.3, 7.6],
  [103.5, 11.6, 9.3],
].map(([u, v, h]) => [...park(u, v), h])

function plaza(b: Batch) {
  function patch(r: number[][], y: number, c: number, k: number) {
    const ring = r.flatMap(([u, v]) => park(u, v))
    b.floor([ring], y, c, k, 4)
    return ring
  }
  const lawn = 0x7f9443
  for (const points of [
    [
      [0, 0],
      [50.6, 0],
      [40.8, 10.7],
      [9.1, 5.6],
    ],
    [
      [0, 2.9],
      [7.9, 8],
      [39.4, 13.6],
      [8.2, 46.5],
      [0, 49.2],
    ],
    [
      [46, 11.9],
      [56.8, 0],
      [89.7, 0],
      [66, 14.8],
    ],
    [
      [74, 14.3],
      [94.9, 0],
      [103.6, 0],
      [84.6, 12.1],
    ],
  ])
    patch(points, 0.021, lawn, S.turf)
  const trim = [park(8.2, 46.5), park(40.4, 12.6), park(97.5, 19.8)]
  const paved = patch(
    [
      [8.2, 46.5],
      [40.4, 12.6],
      [66.8, 16.1],
      [76.6, 12.4],
      [100.4, 16.1],
      [97.5, 19.8],
    ],
    0.027,
    0xe4ddd2,
    S.paver,
  )
  // Cut the last tiles flush to the triangular edge of the plaza. This also
  // keeps the four crossing paths clear of the inlaid granite pattern.
  function inlay(points: Point[]) {
    for (const [i, [x, z]] of trim.entries()) {
      const [x1, z1] = trim[(i + 1) % 3]
      const distance = ([u, v]: Point) => (x1 - x) * (v - z) - (z1 - z) * (u - x)
      const output: Point[] = []
      for (const [j, p] of points.entries()) {
        const q = points[(j + 1) % points.length],
          a = distance(p),
          b = distance(q)
        if (a >= 0) output.push(p)
        if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
          const t = a / (a - b)
          output.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
        }
      }
      if (output.length < 3) return
      points = output
    }
    b.floor([points.flat()], 0.036, 0xbd7d70, S.paver, 4)
  }
  const [x, z] = fountain
  const t = azimuth + 0.21
  for (let row = -7; row <= 10; row++) {
    for (let j = -12; j <= 18; j++) {
      const u = j * 3.12 + 1.56 * (row % 2),
        v = row * 1.37
      const X = x + Math.cos(t) * u - Math.sin(t) * v,
        Z = z + Math.sin(t) * u + Math.cos(t) * v
      if (!inside(paved, X, Z, 1.45)) continue
      const diamond = (s: number): Point[] =>
        [
          [0, -1.187],
          [1.38, 0],
          [0, 1.187],
          [-1.38, 0],
        ].map(([a, b]) => [
          X + (a * Math.cos(t) - b * Math.sin(t)) * s,
          Z + (a * Math.sin(t) + b * Math.cos(t)) * s,
        ])
      const outer = diamond(1),
        inner = diamond(0.61)
      for (let k = 0; k < 4; k++) {
        const l = (k + 1) % 4
        inlay([outer[l], outer[k], inner[k], inner[l]])
      }
    }
  }
  // The bench encircles the mature tree east of the fountain.
  const bed = Array.from({ length: 28 }, (_, i) => {
    const a = (i * tau) / 28
    return [treeWell[0] + Math.cos(a) * 2.74, treeWell[1] + Math.sin(a) * 2.74]
  }).flat()
  b.floor([bed], 0.219, 0x584330, S.turf)
  for (let i = 0; i < 28; i++) {
    const t = (i * tau) / 28
    b.box(
      treeWell[0] + Math.cos(t) * 2.84,
      0.206,
      treeWell[1] + Math.sin(t) * 2.84,
      0.645,
      0.396,
      0.565,
      0x928b7e,
      S.stone,
      t + Math.PI / 2,
    )
  }
  for (const {
    centre: [x, z],
    angle,
  } of seats) {
    function slat(u: number, y: number, d: number, w: number, h: number, s: number, col: number) {
      b.box(
        x + Math.cos(angle) * u - Math.sin(angle) * d,
        y,
        z + Math.sin(angle) * u + Math.cos(angle) * d,
        w,
        h,
        s,
        col,
        S.metal,
        angle,
      )
    }
    for (const u of [-1.11, 1.11]) {
      slat(u, 0.238, 0, 0.059, 0.403, 0.41, 0x363c3c)
      slat(u, 0.591, -0.276, 0.06, 0.652, 0.041, 0x313438)
    }
    for (let i = 0; i < 4; i++) {
      slat(0, 0.454, 0.203 - 0.145 * i, 2.57, 0.053, 0.128, 0x9e673c)
      slat(0, 0.563 + i * 0.104, -0.239 - 0.008 * i, 2.57, 0.094, 0.054, i % 2 ? 0xb5824c : 0x93613b)
    }
  }
}

/** Turn a stepped bowl, seat or plinth about the fountain axis. */
function turn(b: Batch, profile: number[][], color: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      c = ((i + 1) * tau) / n
    for (let j = 1; j < profile.length; j++) {
      const [r, y] = profile[j - 1],
        [s, h, tint] = profile[j]
      b.quad(polar(r, y, c), polar(r, y, a), polar(s, h, a), polar(s, h, c), tint ?? color, S.metal)
    }
  }
}
function basins(b: Batch) {
  turn(
    b,
    [
      [5.06, 0],
      [5.12, 0.12],
      [5.08, 0.159],
      [5.08, 0.442],
      [5.036, 0.478],
      [4.602, 0.478, 0xa09d96],
      [4.565, 0.43],
      [4.565, 0.21],
    ],
    0x665f57,
    64,
  )
  b.floor([circle(4.586)], 0.29, 0x375463, S.water)
  turn(
    b,
    [
      [0.682, 0.257],
      [0.682, 0.472],
      [0.563, 0.56],
      [0.438, 0.92],
      [0.598, 1.03],
      [1.21, 1.119],
      [1.639, 1.304],
      [1.98, 1.519],
      [2.079, 1.667],
      [2.062, 1.727, 0x4f5352],
      [2.189, 1.864],
      [2.244, 1.997],
      [2.184, 2.06, 0xc8c4b6],
      [2.02, 2.052],
      [1.971, 1.942],
    ],
    0x898982,
    40,
  )
  b.floor([circle(2.014)], 1.988, 0x50717e, S.water)
  turn(
    b,
    [
      [0.551, 1.958],
      [0.534, 2.215],
      [0.36, 2.418],
      [0.372, 2.594],
      [0.617, 2.613],
      [0.877, 2.763],
      [0.996, 2.963],
      [1.04, 3.03, 0x434847],
      [1.025, 3.136],
      [1.133, 3.251],
      [1.14, 3.308, 0xd8d2bf],
      [1.029, 3.309],
      [1.013, 3.263],
    ],
    0x999991,
    32,
  )
  b.floor([circle(1.04)], 3.279, 0x60818a, S.water)
  turn(
    b,
    [
      [0.33, 3.257],
      [0.355, 3.432],
      [0.249, 3.623],
      [0.135, 3.803],
      [0.086, 4.104],
      [0.173, 4.178],
      [0.156, 4.211],
      [0.001, 4.211],
    ],
    0x92938d,
    16,
  )
  const gold = 0xd3a03b
  b.rod(polar(-0.254, 4.269, 0), polar(0.254, 4.349, 0), 0.056, 0.056, gold, S.rail, 10)
  for (const s of [-1, 1])
    for (const k of [-1, 1]) {
      const p = polar(0.232 * s, 4.307 + s * 0.036 + k * 0.053, 0)
      b.rod([p[0], p[1] - 0.081, p[2]], p, 0.013, 0.086, gold, S.rail)
      b.rod(p, [p[0], p[1] + 0.081, p[2]], 0.086, 0.013, gold, S.rail)
    }
  for (let i = 0; i < 20; i++) {
    const t = (tau * i) / 20
    b.rod(polar(2.096, 1.819, t), polar(2.203, 1.804, t), 0.079, 0.047, 0x3a3935, S.rail)
    for (const dx of [-0.081, 0.081]) {
      const a = t + dx
      b.quad(
        polar(2.181, 1.891, a),
        polar(2.147, 1.827, a + 0.025),
        polar(2.075, 1.744, a),
        polar(2.147, 1.826, a - 0.025),
        0x4e514d,
        S.metal,
      )
    }
  }
}

function jet(b: Batch, start: Vec, end: Vec, rise: number, thickness = 0.018) {
  const [x, y, z] = start
  let prev = start
  for (let i = 1; i <= 13; i++) {
    const t = i / 13
    const tip: Vec = [
      x + (end[0] - x) * t,
      y + (end[1] - y) * t + rise * 4 * t * (1 - t),
      z + (end[2] - z) * t,
    ]
    b.rod(prev, tip, thickness, thickness * (1 - 0.17 * t), i % 3 ? 0xc9e4e9 : 0xe1eceb, S.water, 3)
    prev = tip
  }
  for (let j = 0; j < 4; j++) {
    const [x, y, z] = end
    const t = (j * tau) / 4
    b.rod(
      end,
      [x + 0.087 * Math.cos(t), y + 0.047 + j * 0.018, z + 0.087 * Math.sin(t)],
      0.044,
      0.012,
      0xf5faff,
      S.water,
      3,
    )
  }
}

// The cast figures share an anatomical profile. Vary rake, coat, size,
// stance and ears between casts. Local +x looks toward the gilded bone.
function animal(b: Batch, t: number, r: number, base: number, size: number, id: number, cat = false): Vec {
  const [x, , z] = polar(r, 0, t)
  const angle = cat ? t + 0.26 : t + Math.PI + Math.sin(523 * id) * 0.18
  const a = Math.cos(angle),
    c = Math.sin(angle)
  const p = (u: number, y: number, v = 0): Vec => [
    x + (a * u - c * v) * size,
    base + y * size,
    z + (c * u + a * v) * size,
  ]
  const coat = [0x89613b, 0x453832, 0xe2ccaa, 0xbd9560, 0x85684f, 0x493725, 0x7f7b74][id % 7]
  const bib = id % 3 === 0 ? 0xe3d3b4 : coat
  const dark = 0x30251c
  const sit = cat || id % 3 === 1
  const leg = sit ? 0.18 : 0.44 + (id % 4) * 0.027
  const lift = cat ? 0.006 : 0.136
  const stretch = sit ? 0.73 : 1.08
  const width = cat ? 0.77 : 0.95 + Math.cos(id) * 0.145
  // Axial sections are [forward, elevation, vertical radius, breadth].
  function loft(profile: number[][], col: number, n = 9) {
    let prev: Vec[] = []
    let previousNormals: Vec[] = []
    for (const [level, [u, y, h, v]] of profile.entries()) {
      const ring: Vec[] = Array.from({ length: n }, (_, i) =>
        p(u, y + h * Math.cos((tau * i) / n), v * width * Math.sin((tau * i) / n)),
      )
      // Cross the local hoop tangent with the longitudinal tangent. Adjacent
      // bands share a normal for a smooth cast, with no smoothing across seams.
      const p0 = profile[Math.max(0, level - 1)],
        p1 = profile[Math.min(profile.length - 1, level + 1)]
      const normals: Vec[] = Array.from({ length: n }, (_, i) => {
        const cos = Math.cos((tau * i) / n),
          sin = Math.sin((tau * i) / n)
        const dx = p1[0] - p0[0],
          dy = p1[1] - p0[1] + (p1[2] - p0[2]) * cos,
          dz = (p1[3] - p0[3]) * sin * width
        const X = -h * sin * dz - v * width * cos * dy,
          Y = v * width * cos * dx,
          Z = h * sin * dx
        const mag = Math.hypot(X, Y, Z) || 1
        return [(a * X - c * Z) / mag, Y / mag, (c * X + a * Z) / mag]
      })
      if (prev.length)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          let index = b.normals.length
          b.quad(prev[i], prev[j], ring[j], ring[i], col, S.metal)
          for (const normal of [previousNormals[i], previousNormals[j], normals[j], normals[i]]) {
            for (const v of normal) b.normals[index++] = v
          }
        }
      prev = ring
      previousNormals = normals
    }
  }
  const chest = sit ? 0.481 : leg + 0.077
  loft(
    [
      [-0.38 * stretch, leg, 0.002, 0.002],
      [-0.335 * stretch, leg, 0.13, 0.088],
      [-0.245 * stretch, leg, 0.192, 0.137],
      [-0.024, 0.5 * (chest + leg), 0.162, 0.121],
      [0.106 * stretch, chest - 0.005, 0.187, 0.148],
      [0.176 * stretch, chest, 0.208, 0.155],
      [0.306 * stretch, chest + 0.04, 0.136, 0.127],
      [0.341 * stretch, chest + 0.051, 0.002, 0.002],
    ],
    coat,
  )
  // Hip, hock, paw and the straighter front legs.
  for (const side of [-1, 1]) {
    const v = side * 0.094 * width
    const hock = p(sit ? 0.092 : -0.287, 0.171, v)
    const toe = p(sit ? 0.04 : -0.274, 0.058, v)
    b.rod(p(-0.203 * stretch, leg, v * 0.83), hock, 0.102, 0.055, coat, S.metal, 5)
    b.rod(hock, toe, 0.056, 0.031, coat, S.metal, 5)
    b.rod(toe, p(sit ? 0.156 : -0.151, 0.032, v), 0.046, 0.031, bib, S.metal, 5)
    const fore = 0.211 * stretch + 0.044 + side * 0.026
    const wrist = p(fore, 0.068, v)
    b.rod(p(fore - 0.037, chest, v), wrist, 0.079, 0.032, bib, S.metal, 5)
    b.rod(wrist, p(fore + 0.116, 0.036, v), 0.046, 0.024, bib, S.metal, 5)
  }
  const neck = 0.258 * stretch
  const nose = neck + (cat ? 0.191 : 0.254 + 0.024 * (id % 3))
  const eye = chest + 0.261
  b.rod(p(0.175 * stretch, chest), p(neck + 0.026, eye), 0.142, 0.094, bib, S.metal, 7)
  b.rod(
    p(neck - 0.034, eye - 0.129),
    p(neck - 0.018, eye - 0.092),
    0.147,
    0.146,
    id % 2 ? 0x83281a : 0x493726,
    S.metal,
  )
  loft(
    [
      [neck - 0.121, eye, 0.002, 0.002],
      [neck - 0.094, eye + 0.009, 0.088, 0.083],
      [neck - 0.026, eye + 0.014, 0.127, 0.118],
      [neck + 0.083, eye + 0.01, 0.119, 0.114],
      [neck + 0.135, eye + lift * 0.49, 0.071, 0.073],
      [nose, eye + lift, 0.048, 0.058],
    ],
    coat,
  )
  const snout = p(nose, eye + lift)
  b.rod(snout, p(nose + 0.036, eye + lift + 0.027), 0.052, 0.024, dark, S.metal)
  for (const side of [-1, 1]) {
    const v = side * 0.102 * width
    b.rod(
      p(neck + 0.067, eye + 0.042, v * 0.82),
      p(neck + 0.093, eye + 0.051, v),
      0.024,
      0.014,
      dark,
      S.metal,
      4,
    )
    const ear = p(neck - 0.047, eye + 0.074, v * 0.73)
    if (cat || id % 2 === 0)
      b.rod(ear, p(neck - 0.034, eye + 0.222, v * 1.26), 0.06, 0.003, coat, S.metal, 5)
    else b.rod(ear, p(neck - 0.086, eye - 0.082, v * 1.29), 0.067, 0.032, dark, S.metal, 5)
  }
  const mid = p(-0.509 * stretch, leg + (sit ? -0.106 : 0.113), 0.044)
  b.rod(p(-0.279 * stretch, leg + 0.039), mid, 0.042, 0.035, coat, S.metal, 5)
  b.rod(mid, p(-0.664 * stretch, leg + (sit ? -0.143 : 0.253), 0.159), 0.035, 0.012, coat, S.metal, 5)
  return snout
}

function sculptures(b: Batch, spray: Batch) {
  const rand = random(443)
  for (const [i, t] of largeDogs.entries()) {
    const tip = animal(b, t, 5.583, 0.043, 1.053 + 0.121 * rand(), i)
    jet(spray, tip, polar(1.378, 1.988, t), 1.518, 0.022)
  }
  for (let j = 0; j < 7; j++) {
    const t = (j * tau) / 7 + 0.038
    const tip = animal(b, t, 4.824, 0.479, 0.622 + rand() * 0.216, j + 4)
    jet(spray, tip, polar(1.51, 1.988, t), 0.921)
  }
  for (let j = 0; j < 6; j++) {
    const t = (j * tau) / 6 + 0.81
    const [x, , z] = polar(3.617, 0, t)
    b.box(x, 0.306, z, 0.678, 0.083, 0.384, 0x625b53, S.metal, t)
    animal(b, t, 3.617, 0.343, 0.498 + rand() * 0.204, j + 11)
  }
  for (let j = 0; j < 7; j++) {
    const t = (j * tau) / 7 + 0.602
    const tip = animal(b, t, 2.039, 2.047, 0.622 + rand() * 0.231, j + 17)
    jet(spray, tip, polar(0.797, 3.278, t), 0.69, 0.017)
  }
  for (let j = 0; j < 3; j++) {
    const t = (j * tau) / 3
    const tip = animal(b, t, 0.863, 3.304, 0.578, j + 24)
    jet(spray, tip, polar(0.109, 4.019, t), 0.23, 0.014)
  }
  animal(b, 2.537, 4.884, 0.478, 0.565, 28, true)
}

export function createBerczy(material: Material) {
  const group = new Group()
  group.name = 'Berczy Park'
  const ground = new Batch(),
    bowl = new Batch(),
    spray = new Batch()
  plaza(ground)
  basins(bowl)
  sculptures(bowl, spray)
  for (let i = 0; i < 20; i++) {
    const t = (tau * i) / 20
    jet(spray, polar(2.2, 1.804, t), polar(2.84, 0.29, t), 0.427, 0.013)
  }
  for (let j = 0; j < 6; j++) {
    const t = (tau * j) / 6
    jet(spray, polar(0.078, 4.106, t), polar(0.91, 3.282, t), 0.475, 0.014)
  }
  group.add(ground.mesh(material, true), bowl.mesh(material, true), spray.mesh(material))
  return group
}
