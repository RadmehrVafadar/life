import * as T from 'three'
import { context2D } from './dom.ts'
import { random } from './geo.ts'
import { frame } from './kerb.ts'
import { type Vec, type Batch, Surface as S } from './mesh.ts'

// The paving survey stops on either side of this raised island. Follow
// the two carriageways and round over the stone nosing between the ramps.
export function islandKerb(b: Batch) {
  const rim = new T.CatmullRomCurve3(
    [
      [-28.5, 34.8],
      [-34.7, 37.9],
      [-36.43, 37.78],
      [-37.95, 36.39],
      [-39.08, 32.7],
      [-38.8, 31.31],
      [-37.98, 30.08],
      [-35.73, 28.48],
      [-29.9, 26.6],
    ].map(([x, z]) => new T.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.39,
  )
  const count = 72
  const floor: number[] = []
  type Section = [Vec, Vec, Vec, Vec, Vec, Vec]
  let prev: Section | undefined
  const rng = random(782)
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      v = rim.getPointAt(t),
      dir = rim.getTangentAt(t)
    const edge = (d: number, y: number): Vec => [v.x - dir.z * d, y, v.z + dir.x * d]
    const height = 0.004 - 0.093 * (1 - T.MathUtils.smoothstep(Math.min(t, 1 - t), 0.16, 0.24))
    const strip: Section = [
      edge(-0.14, -0.111),
      edge(-0.018, -0.104),
      edge(0, height - 0.024),
      edge(0.021, height),
      edge(0.183, height),
      edge(0.247, 0.005),
    ]
    floor.push(strip[5][0], strip[5][2])
    if (prev) {
      for (let j = 0; j < 5; j++) {
        const tint = [0x71665c, 0x8e867d, 0xc5b9a6, 0xcebda6, 0x857968][j]
        b.quad(
          prev[j],
          prev[j + 1],
          strip[j + 1],
          strip[j],
          tint,
          S.concrete,
          0.167,
          0.216,
          i * 0.027,
          rng() * 0.25,
        )
      }
      if (i % 6 === 2) {
        const far = (u: number, offset: number): Vec => [
          v.x - dir.z * u + dir.x * offset,
          height + 0.0015,
          v.z + dir.x * u + dir.z * offset,
        ]
        b.quad(far(0.02, 0), far(0.18, 0), far(0.18, 0.013), far(0.02, 0.013), 0x4c4642)
      }
    }
    prev = strip
  }
  floor.push(-29.9, 26.6, -28.5, 34.8)
  b.floor([floor], 0.0049, 0xd9cfbd, S.concrete, 3.65)
}

// Hand-drawn, seamless autumn leaf enamel. Keep a plain swatch at the top
// for the football panels, incisors, eyes and feet of the public sculpture.
function enamel() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = context2D(canvas)
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, 512, 512)
  c.fillStyle = '#c7331e'
  c.fillRect(0, 16, 512, 496)
  const side = [
    [0, -0.98],
    [0.16, -0.64],
    [0.37, -0.76],
    [0.32, -0.22],
    [0.57, -0.49],
    [0.62, -0.34],
    [0.88, -0.4],
    [0.78, -0.09],
    [0.94, -0.05],
    [0.51, 0.31],
    [0.59, 0.48],
    [0.04, 0.395],
    [0.05, 0.75],
  ]
  const outline = [
    ...side,
    ...side
      .slice(1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ]
  const rand = random(9458)
  c.save()
  c.beginPath()
  c.rect(0, 16, 512, 496)
  c.clip()
  for (let i = 0; i < 84; i++) {
    const x = (i % 8) * 64 + rand() * 54,
      y = 18 + Math.floor(i / 8) * 47 + rand() * 28
    const tint = ['#d8291f', '#bf2818', '#e24b19', '#ff9828', '#ed532d', '#137143', '#2a8936', '#eeab32'][
      Math.floor(rand() * 8)
    ]
    const angle = rand() * 6.28,
      size = rand() * 26 + 38
    for (const dx of [-512, 0, 512]) {
      c.save()
      c.translate(x + dx, y)
      c.rotate(angle)
      c.scale(size, size)
      c.beginPath()
      for (const [u, v] of outline) c.lineTo(u, v)
      c.closePath()
      c.fillStyle = tint
      c.fill()
      c.lineWidth = 0.019
      c.strokeStyle = '#49141b55'
      c.stroke()
      c.beginPath()
      for (const [u, v] of [
        [0, -0.9],
        [0.728, -0.29],
        [-0.721, -0.28],
        [0, 0.732],
      ]) {
        c.moveTo(0, 0.21)
        c.lineTo(u, v)
      }
      c.strokeStyle = '#6c3a1959'
      c.stroke()
      c.restore()
    }
  }
  c.restore()
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export const beaverObstacle = [-37.03, 34.63, -36.53, 34.53, -36.27, 34.966, -36.71, 35.19]
// Facing along the island. Local -X points at the south end of the bench.
const toWorld = frame(-36.773, 34.759, -1.359)
const tau = Math.PI * 2
export function createBeaver() {
  const geo = new T.BufferGeometry()
  const positions: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const col = new T.Color()
  function vertex([x, y, z]: Vec, tint: number, u = 0.5, v = 0.986) {
    const id = positions.length / 3
    positions.push(...toWorld(x, y, z))
    uv.push(u, v)
    col.setHex(tint).multiplyScalar(0.73 + 0.27 * Math.min(1, y / 0.24))
    colors.push(col.r, col.g, col.b)
    return id
  }
  // Loft elliptical cross sections along the spine. The local offsets
  // allow a forward lean, rounded haunches, a bent paw and a flat tail.
  type Slice = [number, number, number, number, number]
  function loft(profile: Slice[], sides: number, col = 0xffffff, paint = true) {
    const start = positions.length / 3
    for (const [i, [y, x, z, rx, rz]] of profile.entries()) {
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides - 0.5) * tau
        const point: Vec = [x + Math.sin(a) * rx, y, z + Math.cos(a) * rz]
        vertex(point, col, paint ? 0.007 + (j / sides) * 0.981 : 0.5, paint ? 0.013 + 0.91 * y : 0.986)
        if (i && j) {
          const q = start + (i - 1) * (sides + 1) + j - 1
          indices.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1)
        }
      }
    }
  }
  function ell(x: number, y: number, z: number, w: number, h: number, d: number, tint = 0xffffff, n = 8) {
    const rows: Slice[] = []
    for (let i = 0; i <= n; i++) {
      const k = (i * Math.PI) / n
      rows.push([y - h * Math.cos(k), x, z, w * Math.sin(k), d * Math.sin(k)])
    }
    loft(rows, n + 3, tint, tint === 0xffffff)
  }
  loft(
    [
      [0.012, 0, 0, 0.054, 0.069],
      [0.065, 0, -0.02, 0.116, 0.114],
      [0.183, 0, -0.019, 0.177, 0.154],
      [0.33, 0, 0, 0.211, 0.192],
      [0.48, 0, 0.014, 0.224, 0.196],
      [0.603, 0, 0.034, 0.207, 0.175],
      [0.736, 0, 0.066, 0.17, 0.147],
      [0.827, 0, 0.093, 0.161, 0.144],
      [0.917, 0, 0.123, 0.15, 0.152],
      [0.987, 0, 0.118, 0.108, 0.105],
      [1.017, 0, 0.115, 0.045, 0.044],
      [1.021, 0, 0.115, 0, 0],
    ],
    20,
  )
  // Broad, flattened paddle curling behind the rear foot.
  loft(
    [
      [0.006, -0.12, -0.203, 0.04, 0.029],
      [0.014, -0.166, -0.181, 0.128, 0.15],
      [0.031, -0.203, -0.17, 0.141, 0.153],
      [0.051, -0.199, -0.16, 0.129, 0.15],
      [0.072, -0.137, -0.133, 0.108, 0.12],
      [0.127, -0.064, -0.072, 0.087, 0.076],
      [0.154, 0, 0, 0.024, 0.046],
    ],
    12,
    0xf5e9de,
  )
  ell(-0.31, 0.031, -0.178, 0.191, 0.029, 0.095, 0xea4131)
  for (const s of [-1, 1]) {
    ell(s * 0.105, 0.286, -0.031, 0.121, 0.183, 0.143)
    ell(s * 0.116, 0.126, -0.017, 0.081, 0.124, 0.098)
    ell(s * 0.119, 0.048, 0.091, 0.086, 0.043, 0.134)
    ell(s * 0.129, 0.939, 0.061, 0.045, 0.043, 0.029)
    ell(s * 0.13, 0.946, 0.081, 0.026, 0.024, 0.013, 0x5f3520, 5)
    ell(s * 0.081, 0.931, 0.241, 0.017, 0.019, 0.012, 0x18130f, 6)
    ell(s * 0.081 - 0.004, 0.937, 0.251, 0.005, 0.005, 0.003, 0xfffdf0, 4)
    ell(s * 0.047, 0.868, 0.253, 0.073, 0.06, 0.057)
    ell(s * 0.021, 0.812, 0.28, 0.018, 0.034, 0.011, 0xfbf2db, 5)
    loft(
      [
        [0.39, 0.192 * s, 0.116, 0.015, 0.01],
        [0.427, 0.194 * s, 0.125, 0.052, 0.078],
        [0.506, 0.171 * s, 0.111, 0.058, 0.082],
        [0.627, 0.153 * s, 0.075, 0.068, 0.087],
        [0.712, 0.137 * s, 0.069, 0.043, 0.059],
        [0.72, 0.12 * s, 0.061, 0.008, 0.013],
      ],
      9,
    )
  }
  ell(0, 0.901, 0.296, 0.054, 0.03, 0.03, 0x443822, 8)
  loft(
    [
      [0.187, -0.141, 0.212, 0.058, 0.053],
      [0.216, -0.139, 0.214, 0.079, 0.082],
      [0.282, -0.15, 0.167, 0.07, 0.079],
      [0.373, -0.157, 0.14, 0.066, 0.057],
      [0.452, -0.176, 0.114, 0.054, 0.05],
    ],
    9,
  )
  ell(-0.132, 0.234, 0.226, 0.09, 0.041, 0.066)
  for (let j = 0; j < 3; j++) ell(-0.184 + j * 0.044, 0.213, 0.261, 0.021, 0.019, 0.043, 0xc52724, 4)
  // Truncate an icosahedron at one third of each edge. Neighbouring faces
  // share the dark seam beneath inset red pentagons and ivory hexagons.
  const ico = new T.IcosahedronGeometry(1).getAttribute('position')
  const nodes: T.Vector3[] = [],
    adjacent: Set<number>[] = []
  const centre = new T.Vector3(-0.144, 0.113, 0.278)
  const at = (i: number, j: number) =>
    nodes[i]
      .clone()
      .lerp(nodes[j], 1 / 3)
      .normalize()
  const xyz = (p: T.Vector3, r: number): Vec => p.clone().multiplyScalar(r).add(centre).toArray()
  function patch(points: T.Vector3[], tint: number) {
    const mid = points.reduce((p, q) => p.add(q), new T.Vector3()).normalize()
    const k = vertex(xyz(mid, 0.111), tint)
    const edge = points.map((pt) => vertex(xyz(pt, 0.107), 0x68534a))
    const inner = points.map((pt) => vertex(xyz(pt.clone().lerp(mid, 0.103).normalize(), 0.109), tint))
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length
      indices.push(k, inner[i], inner[j], edge[i], edge[j], inner[j], edge[i], inner[j], inner[i])
    }
  }
  for (let i = 0; i < ico.count; i += 3) {
    const face = [0, 1, 2].map((j) => {
      const p = new T.Vector3().fromBufferAttribute(ico, i + j)
      const id = nodes.findIndex((pt) => pt.distanceToSquared(p) < 1e-8)
      if (id >= 0) return id
      adjacent.push(new Set())
      return nodes.push(p) - 1
    })
    const corners: T.Vector3[] = []
    for (let j = 0; j < 3; j++) {
      const a = face[j],
        b = face[(j + 1) % 3]
      adjacent[a].add(b)
      adjacent[b].add(a)
      corners.push(at(a, b), at(b, a))
    }
    patch(corners, 0xfffaf1)
  }
  for (const [i, point] of nodes.entries()) {
    const u = new T.Vector3(0, 1, 0).cross(point).normalize(),
      v = point.clone().cross(u)
    const angle = (p: T.Vector3) => Math.atan2(p.dot(v), p.dot(u))
    patch(
      [...adjacent[i]].map((j) => at(i, j)).sort((a, b) => angle(a) - angle(b)),
      0xc82524,
    )
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material = new T.MeshStandardMaterial({ map: enamel(), vertexColors: true, roughness: 0.255 })
  const sculpture = new T.Mesh(geo, material)
  sculpture.name = 'Painted beaver and football'
  sculpture.castShadow = sculpture.receiveShadow = true
  return sculpture
}
