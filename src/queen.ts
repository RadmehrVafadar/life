import { DoubleSide, Group, type Material, MeshStandardMaterial } from 'three'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// Rudy Adlaf Bridge. OSM ways 34587373 and 951764160, extended slightly
// into the survey walls. The two facades run along Queen, oblique to the span.
const sill = (t: number) => 7.65 + 0.9 * t
const deck = 1.13
const at = (t: number, u: number, h: number): Vec => [
  2.2 * (t - 0.5) + u,
  sill(t) + h,
  33.8 * (t - 0.5) - 0.29 * u,
]

// Travel south from the rectangular atrium to the ten-sided arch. Interpolate
// angles and radii separately so the turning ribs don't pinch the passage.
const atrium = [
  [-2.06, -2.5],
  [0, -2.5],
  [2.06, -2.5],
  [2.06, -1.6],
  [2.06, 1.35],
  [2.06, 2.5],
  [0, 2.5],
  [-2.06, 2.5],
  [-2.06, 1.35],
  [-2.06, -1.6],
]
function section(t: number, scale = 1) {
  const loop = atrium.map(([u, v], i) => {
    const start = Math.atan2(v, u) + (i > 5 && v < 0 ? 2 * Math.PI : 0)
    const angle = start * (1 - t) + ((i - 2) * Math.PI * t) / 5
    const radius = Math.hypot(u, v) * (1 - t) + 2.39 * t
    return [Math.cos(angle) * radius, Math.sin(angle) * radius]
  })
  const height = Math.max(...loop.map(([, y]) => y))
  return loop.map(([x, y]) => at(t, x * scale, 2.5 + (2.5 * y * scale) / height))
}

// Split each pane at the deck, even as a seam crosses the floor line.
// Selecting whole facets would leave a staircase of light along the span.
function pane(frame: Batch, glass: Batch, start: Vec[], end: Vec[], i: number, j: number) {
  const corners = [start[i], start[j], end[j], end[i]]
  const h = corners.map((p, k) => p[1] - (k < 2 ? start : end)[0][1] - deck)
  const clear: Vec[] = [],
    frosted: Vec[] = []
  for (let a = 0, b = 3; a < 4; b = a++) {
    if (h[a] * h[b] < 0) {
      const t = h[a] / (h[a] - h[b])
      const p = corners[a].map((v, k) => v + t * (corners[b][k] - v)) as Vec
      clear.push(p)
      frosted.push(p)
    }
    if (h[a] >= 0) clear.push(corners[a])
    if (h[a] <= 0) frosted.push(corners[a])
  }
  for (const p of [frosted, clear])
    for (let k = 1; k + 1 < p.length; k += 2) {
      const d = p[k + 2] ?? p[k + 1]
      if (p === clear) glass.quad(p[0], p[k], p[k + 1], d, 0xffffff)
      else frame.quad(p[0], p[k], p[k + 1], d, 0x797772, S.towerLight, 0, 0, 0.64)
    }
}

function enclosure(frame: Batch, glass: Batch) {
  // Nineteen bronze portals with pale inner faces. The space between
  // successive portals shrinks towards the stone department store.
  let last = section(0)
  for (let k = 1; k <= 20; k++) {
    const t = k / 20
    const half = k === 20 ? 0 : (0.09 + 0.45 * t) / 33.8
    const near = section(t - half),
      far = section(t + half)
    const inner = section(t - half, 0.95),
      back = section(t + half, 0.95)
    for (let i = 0; i < near.length; i++) {
      const j = (i + 1) % near.length
      pane(frame, glass, last, near, i, j)
      frame.rod(last[i], near[i], 0.027, 0.027, 0x504239, S.metal, 4)
      if (!half) continue
      frame.quad(near[i], near[j], far[j], far[i], 0x87654a, S.metal)
      frame.quad(inner[j], inner[i], back[i], back[j], 0x353639, S.towerLight, 0, 0, 0.57)
      frame.quad(near[i], inner[i], inner[j], near[j], 0x403530, S.metal)
      frame.quad(far[i], far[j], back[j], back[i], 0x403530, S.metal)
    }
    last = far
  }
}

function portals(frame: Batch) {
  // Mullions at the mall end, set just in front of the wall of the atrium.
  const angle = -Math.atan(0.29)
  frame.box(...at(0.017, 1.41, 4), 7.74, 8.16, 0.32, 0x244050, S.darkGlass, angle)
  for (let i = 0; i <= 5; i++)
    frame.box(...at(0.023, -2.25 + i * 1.46, 4), 0.085, 8.16, 0.13, 0x8a969a, S.metal, angle)
  for (const h of [-0.08, 2.5, 5.14, 8.1])
    frame.box(...at(0.024, 1.41, h), 7.74, 0.11, 0.15, 0xb9c2c5, S.metal, angle)
  // Stone arch and keystone around the former window on the south facade.
  const arch = (i: number, r: number, t = 0.975) =>
    at(t, r * Math.cos((i * Math.PI) / 17), 2.5 + r * Math.sin((i * Math.PI) / 17))
  for (let i = 0; i < 17; i++) {
    const r = i === 8 ? 3.25 : 3.07
    frame.quad(
      arch(i, 2.37),
      arch(i + 1, 2.37),
      arch(i + 1, r),
      arch(i, r),
      i % 2 ? 0xdac4a9 : 0xe4c69e,
      S.stone,
      0.18,
      0.15,
    )
    frame.quad(arch(i, r), arch(i + 1, r), arch(i + 1, r, 1), arch(i, r, 1), 0xb79d81)
    frame.quad(arch(i, 2.37), arch(i, 2.37, 1), arch(i + 1, 2.37, 1), arch(i + 1, 2.37), 0x796451)
  }
  for (const side of [-1, 1]) {
    frame.box(...at(0.987, side * 2.72, 0.98), 0.73, 3.06, 0.78, 0xb9a78b, S.plain, angle)
    frame.box(...at(0.986, side * 2.72, 2.45), 1.05, 0.19, 0.92, 0xd7c4a5, S.plain, angle)
  }
}

export function createQueenBridge(material: Material) {
  const group = new Group()
  group.name = 'Rudy Adlaf Bridge'
  group.position.set(-548.42, 0, -382.45)
  const frame = new Batch(),
    glass = new Batch()
  enclosure(frame, glass)
  portals(frame)
  // A level crossfall keeps the floor and handrails straight inside the twist.
  frame.quad(at(0, -1.36, deck), at(1, -1.36, deck), at(1, 1.36, deck), at(0, 1.36, deck), 0xbeb9b2)
  for (const side of [-1, 1]) {
    const u = side * 1.3
    frame.rod(at(0, u, 1.16), at(1, u, 1.16), 0.027, 0.027, 0xfff1d4, S.lamp)
    frame.rod(at(0, u, 2.18), at(1, u, 2.18), 0.04, 0.04, 0xc1c7cb, S.metal)
    for (let i = 1; i < 20; i += 2)
      frame.rod(at(i / 20, u, deck), at(i / 20, u, 2.18), 0.022, 0.022, 0x969ea2, S.metal, 4)
  }
  group.add(frame.mesh(material, true))
  const panes = glass.mesh(
    new MeshStandardMaterial({
      color: 0x9bc7d8,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
      side: DoubleSide,
    }),
  )
  panes.material.forceSinglePass = true
  panes.userData.bake = false
  group.add(panes)
  return group
}
