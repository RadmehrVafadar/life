import * as T from 'three'
import { context2D } from './dom.ts'
import { type Point, random } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// City sidewalk voids in paving.json, ordered west to east on each side
// of Bremner. A few metres separate the square wells from the long beds.
// Tree offsets and sizes approximate the August plantings by the aquarium.
function plot(source: number[], offsets: [number, number][], reserved = 0) {
  // A few bike rings have survey positions inside a bed. Set aside a
  // flush grate and concrete landing at that end, leaving the rack usable.
  const across = (s: number) => [
    source[0] + (source[2] - source[0]) * s,
    source[1] + (source[3] - source[1]) * s,
  ]
  const back = (s: number) => [
    source[6] + (source[4] - source[6]) * s,
    source[7] + (source[5] - source[7]) * s,
  ]
  const split = reserved < 0 ? -reserved : 1 - reserved
  const west = [...source.slice(0, 2), ...across(split), ...back(split), ...source.slice(6)]
  const east = [...across(split), ...source.slice(2, 6), ...back(split)]
  const ring = reserved === 0 ? source : reserved < 0 ? east : west
  const grate = reserved === 0 ? undefined : reserved < 0 ? west : east
  const [a, b, c, d, e, f, g, h] = ring
  const cx = (a + c + e + g) / 4,
    cz = (b + d + f + h) / 4
  const angle = Math.atan2(d - b, c - a)
  const length = Math.hypot(c - a, d - b)
  const at = (u: number, v: number): Point => [
    cx + Math.cos(angle) * u - Math.sin(angle) * v,
    cz + Math.sin(angle) * u + Math.cos(angle) * v,
  ]
  const trees: [number, number, number][] = offsets.map(([u, rise]) => [...at(u, 0), rise])
  return { ring, grate, trees, at, length }
}
const plots = [
  plot(
    [-1072, 776.6, -1062.2, 770, -1060.8, 772.2, -1070.6, 778.8],
    [
      [-3.21, 6.32],
      [3.53, 7.04],
    ],
  ),
  plot(
    [-1056.8, 766.7, -1046.4, 761.1, -1045.1, 763.4, -1055.5, 769],
    [
      [-3.47, 7.25],
      [3.06, 6.65],
    ],
  ),
  plot(
    [-1040.6, 758.2, -1029.9, 753.6, -1028.8, 756.1, -1039.6, 760.7],
    [
      [-2.51, 5.85],
      [2.59, 6.18],
    ],
    0.28,
  ),
  plot(
    [-1023.9, 751.1, -1012.6, 747.5, -1011.8, 750.1, -1023, 753.8],
    [
      [-3.52, 6.42],
      [3.16, 7.4],
    ],
  ),
  plot([-1005.4, 745.3, -994.2, 742, -993.4, 744.7, -1004.6, 748], [[-4.15, 6.4]]),
  plot(
    [-960.5, 732.3, -949.2, 728.9, -948.4, 731.5, -959.7, 734.9],
    [
      [-3.29, 5.81],
      [3.54, 6.63],
    ],
  ),
  plot(
    [-937.2, 725.4, -925.8, 722.1, -925, 724.7, -936.4, 728],
    [
      [-3.07, 5.83],
      [3.5, 5.68],
    ],
  ),
  plot(
    [-920, 720.3, -908.7, 717, -907.9, 719.7, -919.2, 723],
    [
      [-2.94, 6.81],
      [2.81, 7.14],
    ],
    0.2,
  ),
  plot(
    [-902.8, 715.3, -891.5, 712, -890.7, 714.7, -902.1, 718],
    [
      [-2.85, 6.33],
      [2.81, 5.87],
    ],
    -0.2,
  ),
  plot([-1056.9, 788.2, -1054.7, 786.8, -1053.2, 788.8, -1055.6, 790.3], [[0, 5.03]]),
  plot(
    [-1050.1, 783.7, -1039.7, 777.9, -1038.4, 780.2, -1048.8, 786],
    [
      [-3.5, 6.85],
      [3.27, 6.51],
    ],
  ),
  plot(
    [-1034.3, 775.1, -1023.5, 770.5, -1022.5, 772.9, -1033.2, 777.5],
    [
      [-3.31, 6.15],
      [3.45, 6.91],
    ],
  ),
  plot(
    [-1017.6, 768.2, -1006.4, 764.5, -1005.6, 766.9, -1016.8, 770.6],
    [
      [-3.33, 6.26],
      [3.38, 6.74],
    ],
  ),
  plot(
    [-1000.5, 762.7, -989.6, 759.5, -988.6, 762, -999.6, 765.1],
    [
      [-3.37, 6.28],
      [3.38, 5.46],
    ],
  ),
  plot([-974.7, 755.2, -972.1, 754.4, -971.3, 756.8, -974, 757.6], []),
  plot(
    [-966.3, 752.7, -954.7, 750.4, -954.2, 752.9, -965.7, 755.2],
    [
      [-3.22, 6.11],
      [3.19, 6.34],
    ],
  ),
  plot([-948.9, 749.2, -937.3, 747, -936.8, 749.5, -948.3, 751.7], [[0.65, 5.31]], -0.52),
  plot(
    [-931.3, 745.8, -919.8, 743.7, -919.3, 746.1, -930.8, 748.3],
    [
      [-3.38, 5.4],
      [3.64, 6.19],
    ],
  ),
  plot(
    [-913.9, 742.5, -902.4, 740.4, -901.9, 742.8, -913.4, 745],
    [
      [-3.37, 5.37],
      [3.12, 6.48],
    ],
  ),
]
// Keep the young maple on the park side of the square well. At standing
// height the centre of the CN Tower remains visible above the blossoms.
export const bremnerTrees: [number, number, number][] = [
  ...plots.flatMap((p) => p.trees),
  [-973.645, 756.742, 4.4],
]
export const bremnerFootprints = plots.map((p) => p.ring)
export const bremnerLamps: Point[] = [
  [-969.4, 752.8],
  [-942.1, 747],
  [-916.9, 742.2],
  [-995.5, 760.4],
  [-1021.1, 768.7],
  [-1045.2, 780],
  [-999.7, 747.2],
  [-1050.3, 766.9],
]

function border(b: Batch, ring: number[], grate?: number[]) {
  if (grate) {
    b.floor([grate], 0.001, 0xdbd8ca, S.concrete, 4.05)
    const [a, d, c, f] = grate
    const len = Math.hypot(c - a, f - d)
    const x = (c - a) / len,
      z = (f - d) / len
    b.strip(a, d, c, f, 0.235, 0.007, 0x35302c, S.metal, 0.23)
    for (let i = 0.06; i < len; i += 0.115) {
      const u = a + x * i,
        v = d + z * i
      b.strip(u - 0.13 * z, v + 0.13 * x, u - 0.33 * z, v + 0.33 * x, 0.048, 0.012, 0x736e62, S.metal)
    }
  }
  // Preserve the slight taper and skew of the City polygons. Four joined
  // faces form a low seat wall, with a narrow stone lip above the soil.
  const points: Point[] = Array.from({ length: 4 }, (_, i) => [ring[i * 2], ring[i * 2 + 1]])
  const inner: Point[] = points.map(([x, z], i) => {
    const p = points[(i + 1) % 4],
      q = points[(i + 3) % 4]
    const a = 0.155 / Math.hypot(p[0] - x, p[1] - z),
      d = 0.155 / Math.hypot(q[0] - x, q[1] - z)
    return [x + a * (p[0] - x) + d * (q[0] - x), z + a * (p[1] - z) + d * (q[1] - z)]
  })
  const ledge = ([x, z]: Point): Vec => [x, 0.264, z]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    const a = points[i],
      d = points[j]
    const span = Math.hypot(d[0] - a[0], d[1] - a[1])
    b.wall(...d, ...a, -0.038, 0.264, 0xa79e8f, S.stone, span / 1.86, 0.16)
    b.wall(...inner[i], ...inner[j], 0.187, 0.264, 0x786c5e, S.stone, span / 1.86, 0.06)
    b.quad(ledge(a), ledge(inner[i]), ledge(inner[j]), ledge(d), 0xc7baa6, S.stone, 0.086, span / 1.86)
    if (span < 4) continue
    for (const f of [0.25, 0.5, 0.75]) {
      const join = (r: Point[], axis: number) => r[i][axis] * (1 - f) + r[j][axis] * f
      b.strip(join(points, 0), join(points, 1), join(inner, 0), join(inner, 1), 0.015, 0.266, 0x756553)
    }
  }
  b.floor([inner.flat()], 0.188, 0x584536, S.turf)
}

// Pack four different clusters of pale petunias below the leaf spray. Each
// blossom is coloured by its vertices. The whole avenue shares this sheet.
function plantSheet(foliage: T.Texture) {
  if (typeof document === 'undefined') return foliage
  const sheet = document.createElement('canvas')
  sheet.width = 256
  sheet.height = 512
  const c = context2D(sheet)
  c.drawImage(foliage.image as CanvasImageSource, 0, 0, 256, 256)
  const rng = random(17571)
  function blossom(x: number, y: number, r: number) {
    c.save()
    c.translate(x, y)
    c.rotate(rng() * Math.PI)
    c.scale(r, r * (0.65 + rng() * 0.35))
    const g = c.createRadialGradient(0, 0, 0.06, 0, 0, 1)
    g.addColorStop(0, '#592829')
    g.addColorStop(0.31, '#e0b2a3')
    g.addColorStop(0.62, '#fff4ed')
    g.addColorStop(0.94, 'white')
    for (let i = 0; i < 5; i++) {
      c.rotate(Math.PI * 0.4)
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-0.86, -0.49, -0.33, -1.23, 0, -0.92)
      c.bezierCurveTo(0.3, -1.2, 0.84, -0.55, 0, 0)
      c.fill()
      c.fillStyle = '#ffdc77'
      c.beginPath()
      c.ellipse(0.056, 0.024, 0.068, 0.03, 0, 0, Math.PI * 2)
      c.fill()
    }
    c.restore()
  }
  for (let i = 0; i < 4; i++) {
    const x = 64 + 128 * (i % 2),
      y = 320 + 128 * Math.floor(i / 2)
    if (!i) blossom(x, y, 54)
    else {
      const n = i + 2
      for (let j = 0; j < n; j++) {
        const angle = (j * Math.PI * 2) / n
        blossom(x + 29 * Math.cos(angle), y + 29 * Math.sin(angle), 27 + rng() * 4)
      }
      blossom(x + 3, y - 1, 29)
    }
  }
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function createBremner(material: T.Material, foliage?: T.Texture): T.Group {
  const group = new T.Group()
  group.name = 'Bremner Boulevard plantings'
  const hard = new Batch(),
    leaves = new Batch()
  const rng = random(226255)
  const green = [0x587a52, 0x739e61, 0x78a960, 0x83ac79, 0x607953]
  const pink = [0xdd2960, 0xfd4670, 0xc02d83, 0xfb9ab2, 0xf8efd0, 0xd87029]
  const red = [0xfff6ee, 0xede9cb, 0xd2252e, 0xeb382e, 0xfb6659]
  function sprig(x: number, y: number, z: number, w: number, h: number, angle: number) {
    const dx = w * Math.cos(angle),
      dz = w * Math.sin(angle)
    const k = 0.26 + rng() * 0.43
    const tint = green[Math.floor(rng() * green.length)]
    const off = leaves.colors.length
    leaves.quad(
      [x - dx - k * dz, y - h, z - dz + k * dx],
      [x + dx - k * dz, y - h, z + dz + k * dx],
      [x + dx + k * dz, y + h, z + dz - k * dx],
      [x - dx + k * dz, y + h, z - dz - k * dx],
      tint,
    )
    for (let j = off; j < off + 6; j++) leaves.colors[j] *= 0.47
  }
  // Flower heads sit on the outside of a rounded clump. Incline each bloom
  // outwards so there is colour both at eye level and from the sidewalk.
  function flowers(x: number, y: number, z: number, r: number, count: number, basket = false) {
    const palette = basket ? red : pink
    for (let i = 0; i < (count > 15 ? 8 : 5); i++) {
      const a = i * 2.4
      sprig(x + r * 0.46 * Math.cos(a), y, z + r * 0.46 * Math.sin(a), r * 0.85, r * 0.71, a + 1.57)
    }
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + rng() * 0.4,
        t = basket ? 0.74 + rng() * 1.56 : rng() * 1.72
      const width = (0.065 + 0.054 * rng()) * (basket ? 0.9 : 1)
      const dx = Math.cos(a),
        dz = Math.sin(a)
      const rad = r * (0.85 + 0.17 * rng()) * Math.sin(t)
      const u = x + dx * rad,
        v = z + dz * rad,
        H = y + Math.cos(t) * r * 0.67
      const tilt = Math.cos(t),
        rise = Math.sin(t)
      const pt = (d: number, h: number): Vec => [
        u + width * (dz * d - dx * h * tilt),
        H + h * width * rise,
        v - width * (dx * d + dz * h * tilt),
      ]
      const id = Math.floor(rng() * 4)
      leaves.quad(
        pt(-1, -1),
        pt(1, -1),
        pt(1, 1),
        pt(-1, 1),
        palette[Math.floor(rng() * palette.length)],
        1,
        0.5,
        0.25,
        (id % 2) * 0.5,
        Math.floor(id / 2) * 0.25,
      )
    }
  }
  for (const plot of plots) {
    border(hard, plot.ring, plot.grate)
    const [x, z] = plot.at(0, 0)
    const near = Math.hypot(x + 968, z - 755) < 39
    if (plot.length < 3) {
      for (let j = 0; j < 16; j++) {
        const phi = j * 2.4
        sprig(x + 0.53 * Math.cos(phi), 0.39, z + 0.53 * Math.sin(phi), 0.43, 0.24, phi + 1.57)
      }
      flowers(x, 0.58, z, 0.71, near ? 76 : 26)
      continue
    }
    for (let u = -plot.length / 2 + 0.72; u < plot.length / 2 - 0.66; u += near ? 0.59 : 0.98) {
      const rise = 0.22 + 0.15 * rng()
      for (const side of [-1, 1]) {
        const [x, z] = plot.at(u, side * (0.5 + 0.13 * rng()))
        sprig(x, rise + 0.16, z, near ? 0.59 : 0.79, rise, side < 0 ? Math.PI : 0)
        if (near) sprig(x, rise + 0.17, z, 0.63, rise, 1.2 + rng() * 1.9)
      }
    }
    for (const side of [-1, 1]) {
      const [x, z] = plot.at(side * (plot.length / 2 - 0.91), 0.02)
      flowers(x, 0.655, z, 0.52, near ? 22 : 8)
    }
  }
  for (const [x, z] of bremnerLamps) {
    const dx = 0.432,
      dz = -0.123
    hard.rod([x - dx, 3.16, z - dz], [x + dx, 3.16, z + dz], 0.035, 0.035, 0x343839, S.metal, 5)
    for (const side of [-1, 1]) {
      const u = x + dx * side,
        v = z + dz * side
      hard.rod([u, 2.99, v], [u, 3.26, v], 0.145, 0.291, 0x342e29, S.metal, 8)
      flowers(u, 3.27, v, 0.405, Math.hypot(x + 968, z - 755) < 35 ? 42 : 13, true)
    }
  }
  const rims = hard.mesh(material, true)
  rims.name = 'Stone borders, flower beds and lamp baskets'
  group.add(rims)
  if (foliage) {
    const shrub = leaves.mesh(
      new T.MeshLambertMaterial({
        map: plantSheet(foliage),
        vertexColors: true,
        side: T.DoubleSide,
        alphaTest: 0.43,
      }),
    )
    shrub.name = 'Bremner shrubs'
    const uv = new Float32Array((leaves.tiles.length / 3) * 2)
    for (let i = 0, j = 0; i < leaves.tiles.length; i += 3) {
      uv[j++] = leaves.tiles[i]
      uv[j++] = leaves.tiles[i + 2] ? leaves.tiles[i + 1] : 0.505 + leaves.tiles[i + 1] * 0.49
    }
    shrub.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
    shrub.geometry.deleteAttribute('tile')
    group.add(shrub)
  }
  return group
}
