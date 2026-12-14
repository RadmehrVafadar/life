import * as T from 'three'
import { context2D } from './dom.ts'
import { type Point, random } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// The City road polygons meet at the edges of this 120 m refuge, which
// has no sidewalk polygon of its own. Preserve the surveyed curb vertices.
const island = [
  -29.9, 26.6, -12, 21.2, -6.3, 18.8, 72.6, -23.5, 78, -26.4, 79.3, -26.5, 80.3, -25.7, 80.6, -24.5, 80.1,
  -23.6, 74.3, -20.3, 23.3, 7, -28.5, 34.8,
]
const bearing = -Math.atan(0.536)
const centre = (x: number) => 17.2 - 0.536 * x
const line = (x: number, z: number, angle: number) => {
  const dx = Math.cos(angle),
    dz = Math.sin(angle)
  const point = (u: number, v: number): Point => [x + u * dx - v * dz, z + u * dz + v * dx]
  const at = (u: number, y: number, v: number): Vec => [x + u * dx - v * dz, y, z + u * dz + v * dx]
  function rectangle(start: number, end: number, width: number) {
    return [...point(start, width), ...point(start, -width), ...point(end, -width), ...point(end, width)]
  }
  return { at, point, rectangle, angle }
}

// The western planter flares out between two carriageways. Its two rounded
// courses form a ledge. East of the sign, short stone beds leave openings
// between the streetlamps. The planted strips are offset towards Wellington.
function bed(a: number, z: number, b: number, t: number, west: number, east = west) {
  const frame = line(a, z, Math.atan2(t - z, b - a))
  const length = Math.hypot(b - a, t - z)
  const width = (u: number) => west + ((east - west) * u) / length
  function rim(inset: number) {
    const points: Point[] = []
    const radius = Math.min(west, east) * 0.46
    for (let i = 0; i < 4; i++) {
      const end = i === 1 || i === 2
      const u = end ? length - inset - radius : inset + radius
      const v = (i < 2 ? -1 : 1) * (width(u) - inset - radius)
      for (let j = 0; j <= 3; j++) {
        const angle = ((i - 2 + j / 3) * Math.PI) / 2
        points.push(frame.point(u + radius * Math.cos(angle), v + radius * Math.sin(angle)))
      }
    }
    return points
  }
  return { frame, width, length, rim }
}
type Bed = ReturnType<typeof bed>
const beds = [
  bed(-27.39, 29.32, -10.4, 22.62, 2.27, 1.15),
  ...[
    [6.78, 19.87],
    [23.4, 35.89],
    [39.26, 49.92],
    [53.35, 66.1],
    [69.9, 75.6],
  ].map(([a, b]) => bed(a, centre(a), b, centre(b), 1.026)),
]
// Two surveyed points were out in the westbound lane. The corrected centres
// at 9.8 and 17.4 replace those points in the same tree pass as nearby trees.
export const medianTrees: [number, number, number][] = [
  [-16.29, 24.87, 6.39],
  [-12.11, 23.33, 6.13],
  [9.8, 11.8, 6.9],
  [17.4, 7.8, 6.25],
  [24.86, 3.82, 6.15],
  [34.06, -1.09, 5.38],
  [47.97, -8.76, 5.86],
  [62.47, -16.37, 6.06],
  [73.34, -22.05, 5.47],
]
const trailer = line(-5.39, 20.12, bearing)
const barriers = [
  [6.35, 24.02, 9.12, 22.06],
  [9.13, 22.06, 11.49, 20.54],
  [11.52, 20.53, 12.86, 19.92],
  [26.9, 14.26, 28.34, 13.75],
]
export const medianFootprints = [
  ...beds.map((b) => b.rim(0).flat()),
  trailer.rectangle(-1.36, 1.98, 1.067),
  ...barriers.map(([a, b, c, d]) =>
    line(a, b, Math.atan2(d - b, c - a)).rectangle(0, Math.hypot(c - a, d - b), 0.316),
  ),
]

function hardscape(b: Batch) {
  b.floor([island], 0.006, 0xdac8ad, S.paver, 3.3)
  for (let i = 0; i + 2 < island.length; i += 2) {
    const [x, z, a, d] = island.slice(i, i + 4)
    b.wall(a, d, x, z, -0.177, 0.007, 0x988d77, S.stone, Math.hypot(a - x, d - z) / 2, 0.11)
    b.strip(x, z, a, d, 0.192, 0.011, 0xdbcdb5, S.concrete, 0.096)
  }
  // Eastbound hatched shoulder. Stop before the refuge crossing and start
  // the dashed divider on the driver's right, alongside the blue end caps.
  const frame = line(-28.5, 34.8, bearing)
  const { point } = frame
  const paint = (u: number, v: number, w: number, d: number, width: number) => {
    b.strip(...point(u, v), ...point(w, d), width, -0.101, 0xf6f4e7, S.paint)
  }
  paint(2.2, 1.04, 19.8, 1.04, 0.124)
  paint(19.8, 1.04, 24, 0.13, 0.124)
  for (let j = 0; j < 7; j++) {
    const u = 3.95 + 2.46 * j
    paint(u, 0.069, u - 0.665, 0.994, 0.485)
  }
  for (let u = 3.45; u < 112; u += 7.5) {
    // A longer gap at the start of the curbside dining area.
    if (u > 34 && u < 41) continue
    paint(u, 4.62, u + 2.94, 4.62, 0.127)
  }
}

function edging(b: Batch, plot: Bed, first: boolean, rng: () => number) {
  const { rim } = plot
  const course = (y: number, h: number, gap: number, depth: number, tint: number) => {
    const outer = rim(gap),
      inner = rim(gap + depth)
    const at = ([x, z]: Point, height: number): Vec => [x, height, z]
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length
      const p = outer[i],
        q = outer[j]
      const span = Math.hypot(p[0] - q[0], p[1] - q[1])
      b.wall(...q, ...p, y, y + h, tint, S.stone, span / 2.1, h / 2.1, 0.23, 0)
      b.quad(
        at(p, y + h),
        at(inner[i], y + h),
        at(inner[j], y + h),
        at(q, y + h),
        tint,
        S.stone,
        depth / 2.1,
        span / 2.1,
      )
      if (first && span > 2) {
        for (let j = 1; j < Math.ceil(span / 2); j++) {
          const ratio = j / Math.ceil(span / 2)
          const edge = (a: Point, c: Point): Point => [
            a[0] + ratio * (c[0] - a[0]),
            a[1] + ratio * (c[1] - a[1]),
          ]
          b.strip(
            ...edge(p, q),
            ...edge(inner[i], inner[(i + 1) % inner.length]),
            0.014,
            y + h + 0.002,
            0x625747,
          )
        }
      }
    }
  }
  if (first) {
    course(0.004, 0.168, 0, 0.29, 0xcfc5b6)
    course(0.17, 0.014, 0.238, 0.084, 0x71695f)
    course(0.184, 0.163, 0.232, 0.18, 0xcfc7b5)
  } else {
    course(0.003, 0.32, 0.024, 0.256, 0xa9a08a)
    // A staggered, split-faced wall without hidden back faces on each block.
    // Keep the end radii continuous where the top course turns the corner.
    for (const side of [-1, 1]) {
      const {
        frame: { at },
        width,
        length,
      } = plot
      const end = length - 0.46
      for (let row = 0; row < 3; row++) {
        let u = 0.46
        while (u < end) {
          const v = Math.min(end, u + 0.36 + rng() * 0.49)
          const depth = width(u) + rng() * 0.035
          const y = 0.008 + row * 0.119
          const tint = [0xc8bda4, 0xc0b499, 0xcec5ae, 0xbeb59f][Math.floor(rng() * 4)]
          const start = side > 0 ? u : v - 0.009,
            finish = side > 0 ? v - 0.009 : u
          const front = side * depth
          b.quad(
            at(start, y, front),
            at(finish, y, front),
            at(finish, y + 0.108, front),
            at(start, y + 0.108, front),
            tint,
            S.stone,
            (v - u) / 1.54,
            0.089,
            rng(),
            rng(),
          )
          if (row === 2) {
            const back = front - side * 0.273
            b.quad(
              at(start, y + 0.108, front),
              at(finish, y + 0.108, front),
              at(finish, y + 0.108, back),
              at(start, y + 0.108, back),
              tint,
              S.stone,
              (v - u) / 1.54,
              0.18,
              rng(),
              rng(),
            )
          }
          u = v
        }
      }
    }
  }
  b.floor([rim(first ? 0.395 : 0.245).flat()], 0.302, 0x443928, S.turf)
}

// Clipped privet and hostas. Each spray has an inclined crown, a darker skirt
// and an outward normal. Overlapping layers on three axes keep coverage when
// walking alongside the planters or looking straight down.
function planting(hard: Batch, leaves: Batch, plot: Bed, first: boolean, rng: () => number) {
  const {
    frame: { at },
    width,
    length,
  } = plot
  function spray(
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    angle: number,
    lean: number,
    tint: number,
  ) {
    const du = w * Math.cos(angle),
      dv = w * Math.sin(angle)
    const x = lean * dv,
      z = -lean * du
    const a = at(u - du - x, y - h, v - dv - z),
      b = at(u + du - x, y - h, v + dv - z)
    const c = at(u + du + x, y + h, v + dv + z),
      d = at(u - du + x, y + h, v - dv + z)
    const start = leaves.normals.length
    leaves.quad(a, b, c, d, tint)
    for (let i = 0; i < 4; i++) {
      const j = start + i * 3
      const dy = i < 2 ? 0.18 : 0.84
      const nx = leaves.normals[j],
        nz = leaves.normals[j + 2]
      const q = 1 / Math.hypot(nx, dy, nz)
      leaves.normals[j] = nx * q
      leaves.normals[j + 1] = dy * q
      leaves.normals[j + 2] = nz * q
      const shade = i < 2 ? 0.56 : 1.04
      leaves.colors[j] *= shade
      leaves.colors[j + 1] *= shade
      leaves.colors[j + 2] *= shade
    }
  }
  const step = first ? 0.269 : 0.365
  const tints = [0x61886c, 0x81a174, 0x5e804f, 0x709574, 0x8ea789]
  const tint = () => tints[Math.floor(rng() * tints.length)]
  for (let u = 0.47; u < length - 0.39; u += step) {
    const reach = width(u) - (first ? 0.536 : 0.36)
    const rise = (first ? 0.672 : 0.439) + 0.024 * Math.sin(u * 2.13) + rng() * 0.048
    for (const side of [-1, 1]) {
      const v = side * reach
      const angle = (side < 0 ? Math.PI : 0) + rng() * 0.76 - 0.38
      spray(u, rise, v, 0.36 + rng() * 0.19, first ? 0.39 : 0.194, angle, 0.17 + rng() * 0.37, tint())
      spray(u, rise, v * 0.83, 0.475, first ? 0.37 : 0.19, angle + 1.16, 0.37, tint())
    }
    const n = Math.ceil(reach / 0.37)
    for (let j = -n; j <= n; j++) {
      const v = (j * reach) / n
      spray(u, rise + (first ? 0.213 : 0.099), v, 0.369, 0.096, rng() * Math.PI * 2, 0.89, tint())
    }
  }
  // A crosswise layer at either end hides the soil under the hedge when
  // approaching end-on from Church. Leave the concrete lip exposed.
  for (const end of [false, true]) {
    const u = end ? length - 0.46 : 0.46
    const reach = width(u) - (first ? 0.57 : 0.39)
    const a = ((end ? -1 : 1) * Math.PI) / 2
    for (let v = -reach; v <= reach; v += 0.216) {
      spray(u, first ? 0.674 : 0.47, v, 0.382, first ? 0.397 : 0.206, a + rng() * 0.39 - 0.19, 0.22, tint())
      spray(
        u + (end ? -0.12 : 0.12),
        first ? 0.68 : 0.462,
        v,
        0.378,
        first ? 0.381 : 0.211,
        a + 0.71,
        0.23,
        tint(),
      )
    }
  }
  if (first) return
  for (let u = 2.3; u < length - 1.5; u += 3.28 + rng() * 0.61) {
    const v = rng() * 0.4 - 0.24
    for (let j = 0; j < 10; j++) {
      const a = j * 2.39
      const l = j < 6 ? 0.325 : 0.134
      spray(
        u + Math.sin(a) * l,
        j < 6 ? 0.724 : 0.952,
        v + Math.cos(a) * l,
        0.362,
        0.285,
        a,
        0.76,
        j < 6 ? 0xbfda6e : 0x918a60,
      )
    }
    for (let j = 0; j < 22; j++) {
      const a = rng() * Math.PI * 2,
        r = rng() * 0.415
      const x = u + r * Math.sin(a),
        z = v + r * Math.cos(a),
        y = 1.086 - 1.56 * r * r + rng() * 0.104
      const colour = [0xef3828, 0xef2545, 0x9e3797, 0xf76256, 0xf4dfd5][Math.floor(rng() * 5)]
      const w = rng() * 0.032 + 0.034
      hard.quad(
        at(x - w, y, z),
        at(x + w, y - 0.023, z - 0.016),
        at(x + w * 0.53, y + w, z),
        at(x - w * 0.76, y + w, z + 0.02),
        colour,
      )
    }
  }
}

// The portable sign was parked on the break in the median in August 2026.
// Draw its matrix, photovoltaic cells and the barrier stencil on one sheet.
function decals() {
  if (typeof document === 'undefined') return null
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 512
  const c = context2D(sheet)
  c.fillStyle = '#18191d'
  c.fillRect(0, 0, 512, 512)
  const letters: Record<string, number[]> = {
    C: [14, 17, 16, 16, 16, 17, 14],
    L: [16, 16, 16, 16, 16, 16, 31],
    O: [14, 17, 17, 17, 17, 17, 14],
    S: [15, 16, 16, 14, 1, 1, 30],
    E: [31, 16, 16, 30, 16, 16, 31],
    D: [30, 17, 17, 17, 17, 17, 30],
    N: [17, 17, 25, 21, 19, 17, 17],
    I: [31, 4, 4, 4, 4, 4, 31],
    G: [14, 17, 16, 23, 17, 17, 15],
    H: [17, 17, 17, 31, 17, 17, 17],
    T: [31, 4, 4, 4, 4, 4, 4],
    Y: [17, 17, 10, 4, 4, 4, 4],
  }
  for (const [i, word] of ['CLOSED', 'NIGHTLY'].entries()) {
    for (let j = 0; j < word.length; j++) {
      const glyph = letters[word[j]]
      for (let row = 0; row < 7; row++)
        for (let col = 0; col < 5; col++) {
          const x = 256 + ((j - word.length / 2) * 6 + col + 1) * 11.25,
            y = 69 + row * 12 + i * 115
          const on = glyph[row] & (1 << (4 - col))
          c.fillStyle = on ? '#ffab3c' : '#472821'
          c.shadowColor = '#fb6214'
          c.shadowBlur = on ? 8 : 0
          c.beginPath()
          c.arc(x, y, on ? 4.21 : 3.03, 0, 2 * Math.PI)
          c.fill()
        }
    }
  }
  c.shadowBlur = 0
  c.fillStyle = '#144c8c'
  c.fillRect(0, 306, 512, 100)
  c.fillStyle = '#edeadf'
  c.font = 'bold 86px Arial'
  c.textAlign = 'center'
  c.fillText('Toronto', 283, 386, 340)
  c.strokeStyle = '#edeadf'
  c.lineWidth = 4
  c.beginPath()
  for (const [x, y] of [
    [34, 378],
    [34, 335],
    [48, 342],
    [48, 379],
    [61, 379],
    [61, 334],
    [75, 328],
    [75, 379],
    [86, 379],
    [86, 323],
    [100, 337],
    [100, 383],
    [27, 383],
  ])
    c.lineTo(x, y)
  c.stroke()
  c.fillStyle = '#a0b3bb'
  c.fillRect(0, 410, 512, 102)
  const rng = random(8573)
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < 10; i++) {
        c.fillStyle = rng() < 0.5 ? '#284477' : '#253960'
        c.fillRect(4 + k * 169 + i * 16.5, 413 + j * 16, 15.75, 15.4)
      }
  const texture = new T.CanvasTexture(sheet)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
function notice(hard: Batch, print: Batch) {
  const { at: p, angle } = trailer
  const orange = 0xe06121,
    black = 0x1a1b20,
    steel = 0xb1b6b4
  function box(u: number, y: number, v: number, w: number, h: number, d: number, tint: number) {
    hard.box(...p(u, y, v), w, h, d, tint, S.metal, angle)
  }
  // Chassis, independent jack feet, tongue, two battery boxes and rear lights.
  for (const side of [-1, 1]) {
    box(-0.239, 0.435, 0.528 * side, 1.91, 0.087, 0.105, orange)
    box(-0.284, 0.587, 0.316 * side, 1.126, 0.263, 0.461, orange)
    box(-0.284, 0.735, 0.316 * side, 1.159, 0.054, 0.488, 0xf07e37)
    box(-0.885, 0.661, 0.337 * side, 0.05, 0.072, 0.118, 0xad2722)
    for (const u of [-1.173, 0.646]) {
      const s = 0.786 * side
      hard.rod(p(u, 0.01, s), p(u, 0.61, s), 0.029, 0.029, steel, S.metal)
      box(u, 0.027, s, 0.13, 0.037, 0.128, steel)
      box(u, 0.512, s, 0.117, 0.052, 0.105, 0x474748)
    }
    const v = 0.775 * side
    const wheel = (u: number, y: number, d: number) => p(-0.175 + u, 0.343 + y, v + d * side)
    hard.rod(wheel(0, 0, -0.105), wheel(0, 0, 0.105), 0.333, 0.333, black, 0, 14)
    for (const [r, d, tint] of [
      [0.332, 0.106, 0x19191b],
      [0.228, 0.11, steel],
      [0.14, 0.116, 0x48494c],
      [0.065, 0.139, steel],
    ]) {
      const arc = (i: number) =>
        wheel(r * Math.cos((i * Math.PI) / 7), r * side * Math.sin((i * Math.PI) / 7), d)
      for (let i = 0; i < 14; i += 2) hard.quad(wheel(0, 0, d), arc(i), arc(i + 1), arc(i + 2), tint)
    }
    for (let j = 0; j < 6; j++) {
      const arc = (i: number, v: number) =>
        wheel(0.403 * Math.cos((i * Math.PI) / 6), 0.394 * Math.sin((i * Math.PI) / 6), v)
      hard.quad(arc(j, -0.148), arc(j, 0.151), arc(j + 1, 0.151), arc(j + 1, -0.148), steel, S.metal)
    }
    hard.rod(p(0.446, 0.416, side * 0.572), p(1.66, 0.412, 0), 0.042, 0.042, orange, S.metal)
  }
  for (const u of [-1.173, 0.646]) box(u, 0.422, 0, 0.119, 0.084, 1.63, orange)
  box(1.31, 0.425, 0, 1.45, 0.092, 0.092, orange)
  box(1.967, 0.444, 0, 0.272, 0.115, 0.114, steel)
  hard.rod(p(0.07, 0.51, 0), p(0.07, 1.98, 0), 0.112, 0.088, orange, S.metal)
  box(0.45, 0.843, 0, 0.286, 0.616, 0.776, 0xcf511e)
  const [x, z] = trailer.point(-0.119, 0)
  const face = line(x, z, angle + Math.PI / 2 - 0.165)
  const f = face.at
  hard.box(x, 1.876, z, 2.315, 1.411, 0.171, black, S.metal, face.angle)
  for (const u of [-1.137, 1.137])
    for (const y of [1.225, 1.896, 2.52])
      hard.box(...f(u, y, 0.087), 0.02, 0.022, 0.011, steel, 0, face.angle)
  print.quad(
    f(-1.09, 1.232, 0.093),
    f(1.09, 1.232, 0.093),
    f(1.09, 2.515, 0.093),
    f(-1.09, 2.515, 0.093),
    0xffffff,
    0,
    0.99,
    0.58,
    0.005,
    0.414,
  )
  for (const u of [-0.83, 0.83]) hard.rod(f(u, 2.54, 0), f(u, 2.854, -0.033), 0.033, 0.033, steel, S.metal)
  hard.quad(
    f(-0.99, 2.625, 0.249),
    f(0.99, 2.625, 0.249),
    f(0.99, 3.121, -0.313),
    f(-0.99, 3.121, -0.313),
    steel,
    S.metal,
  )
  print.quad(
    f(-0.96, 2.649, 0.237),
    f(0.96, 2.649, 0.237),
    f(0.96, 3.108, -0.284),
    f(-0.96, 3.108, -0.284),
    0xffffff,
    0,
    1,
    0.191,
    0,
    0.003,
  )
  // Black and white one-way arrow at the stone end cap.
  const arrow = line(-8.86, 21.1, bearing + 0.52)
  const a = arrow.at
  hard.rod(a(0, 0, 0), a(0, 2.86, 0), 0.041, 0.034, 0x9a988c, S.metal)
  hard.box(...a(0, 2.59, 0.041), 1.085, 0.324, 0.041, black, 0, arrow.angle)
  hard.quad(
    a(-0.48, 2.52, 0.064),
    a(0.192, 2.52, 0.064),
    a(0.192, 2.65, 0.064),
    a(-0.48, 2.65, 0.064),
    0xe2e7dd,
  )
  hard.quad(
    a(0.174, 2.455, 0.064),
    a(0.49, 2.586, 0.064),
    a(0.174, 2.716, 0.064),
    a(0.174, 2.586, 0.064),
    0xe2e7dd,
  )
}

function protection(b: Batch, print: Batch) {
  for (const [i, [a, d, c, e]] of barriers.entries()) {
    const { at, angle, point } = line(a, d, Math.atan2(e - d, c - a))
    const length = Math.hypot(c - a, e - d)
    const blue = [0x1c5fa8, 0x1a5798, 0x225a9a, 0x205698][i]
    const profile = [
      [-0.323, -0.12],
      [0.323, -0.12],
      [0.323, -0.019],
      [0.188, 0.182],
      [0.152, 0.537],
      [0.152, 0.61],
      [-0.152, 0.61],
      [-0.152, 0.537],
      [-0.188, 0.182],
      [-0.323, -0.019],
    ]
    const r = (i: number, u: number) => at(u, profile[i][1], profile[i][0])
    for (let j = 1; j < profile.length; j++) {
      const tint = j === 5 || j === 7 ? 0xc9cdc9 : j === 1 ? 0x233348 : blue
      b.quad(r(j - 1, 0), r(j - 1, length), r(j, length), r(j, 0), tint)
    }
    for (const u of [0, length]) {
      for (const [k, j, l, h] of [
        [0, 1, 2, 9],
        [9, 2, 3, 8],
        [8, 3, 4, 7],
        [7, 4, 5, 6],
      ])
        b.quad(r(k, u), r(j, u), r(l, u), r(h, u), blue)
    }
    if (i < 2) {
      const l = length / 2 - 0.61,
        h = length / 2 + 0.61
      print.quad(
        at(h, 0.235, -0.188),
        at(l, 0.235, -0.188),
        at(l, 0.469, -0.166),
        at(h, 0.469, -0.166),
        0xffffff,
        0,
        0.981,
        0.184,
        0.009,
        0.213,
      )
    }
    for (const u of [0.255, length - 0.255])
      b.box(...at(u, 0.617, 0), 0.113, 0.014, 0.082, 0x394550, 0, angle)
    if (i >= 1) {
      const pole = line(...point(length * 0.47, 0), angle + Math.PI / 2)
      const p = pole.at
      b.box(...p(0, 0.924, 0), 0.048, 0.674, 0.063, 0x999997, S.metal, pole.angle)
      b.box(...p(0, 1.088, 0), 0.325, 0.761, 0.041, 0xe1a030, 0, pole.angle)
      for (let j = 0; j < 3; j++) {
        const y = 0.725 + j * 0.22
        b.quad(
          p(-0.161, y, 0.023),
          p(0.161, y + 0.16, 0.023),
          p(0.161, y + 0.273, 0.023),
          p(-0.161, y + 0.113, 0.023),
          0x17191a,
        )
      }
      b.quad(
        p(0.161, 0.708, -0.023),
        p(-0.161, 0.708, -0.023),
        p(-0.161, 1.465, -0.023),
        p(0.161, 1.465, -0.023),
        0xc4c6bf,
        S.metal,
      )
    }
  }
}

export function createMedian(material: T.Material, foliage: T.Texture) {
  const group = new T.Group()
  group.name = 'Front Street East median'
  const hard = new Batch(),
    leaves = new Batch(),
    print = new Batch()
  const rng = random(202608)
  hardscape(hard)
  for (const [i, plot] of beds.entries()) {
    edging(hard, plot, i === 0, rng)
    planting(hard, leaves, plot, i === 0, rng)
  }
  notice(hard, print)
  protection(hard, print)
  const concrete = hard.mesh(material, true)
  concrete.name = 'Curb, planters, trailer and barriers'
  group.add(concrete)
  function textured(b: Batch, name: string, mat: T.Material, shadow: boolean) {
    const mesh = b.mesh(mat, shadow)
    const uv = new Float32Array((b.tiles.length / 3) * 2)
    for (let i = 0, j = 0; i < b.tiles.length; i += 3) {
      uv[j++] = b.tiles[i]
      uv[j++] = b.tiles[i + 1]
    }
    mesh.name = name
    mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    mesh.geometry.deleteAttribute('tile')
    group.add(mesh)
  }
  textured(
    leaves,
    'Front hedgerow',
    new T.MeshLambertMaterial({
      map: foliage,
      vertexColors: true,
      side: T.DoubleSide,
      alphaTest: 0.45,
    }),
    true,
  )
  const map = decals()
  textured(
    print,
    'Portable message board and barrier stencils',
    new T.MeshLambertMaterial({
      map,
      side: T.DoubleSide,
      emissive: 0x757575,
      emissiveMap: map,
    }),
    false,
  )
  return group
}
