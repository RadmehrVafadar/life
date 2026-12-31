import * as T from 'three'
import { extent, random, type City } from './geo.ts'
import { Batch, Surface as S } from './mesh.ts'
import { context2D } from './dom.ts'

export type Business = [number, number, string, string]
type Edge = {
  x: number
  z: number
  dx: number
  dz: number
  len: number
  top: number
  ring: number[]
  edge: number
}
type Sign = {
  edge: Edge
  u: number
  name: string
  kind: string
  width: number
  px: number
  pz: number
  start: number
  end: number
}
const clamp = T.MathUtils.clamp
const cell = (v: number) => Math.floor(v / 32)
const grid = (i: number, j: number) => i * 4096 + j

function custom(x: number, z: number, name: string) {
  if (Math.hypot(x + 1023.8, z - 741.1) < 2 && /ripley/i.test(name)) return true
  if (Math.hypot(x + 587.7, z - 381.7) < 2 && /mean bao/i.test(name)) return true
  if ((x > -2 && x < 59 && z > -40 && z < 2) || (x > 15 && x < 85 && z > -2 && z < 27)) return true
  if (x < -952 && x > -970 && z > 1110 && z < 1120 && /queens harbour|amsterdam brewing/i.test(name))
    return true
  if (x > -139 && x < -79 && z > 82 && z < 125 && /c\.c\.|fresh|benares|winners/i.test(name)) return true
  if (x > -102 && x < -71 && z > -36 && z < 30 && /sukhothai|subway|rc coffee|valet cleaners/i.test(name))
    return true
  if (x > -110 && x < -53 && z > 15 && z < 84 && /firkin|works|rexall|tim hortons|gateway/i.test(name))
    return true
  return x > -32 && x < 0 && z > 32 && z < 55
}

// The survey is a series of roof contours. Match each recorded entrance to a
// long exterior wall, then divide its available display space between tenants.
export function shopFronts(city: City, shops: Business[]) {
  const maxDistance = 7
  const edges = new Map<number, Edge[]>()
  // Only cells containing an entrance will ever query the wall index.
  for (const [x, z] of shops) edges.set(grid(cell(x), cell(z)), [])
  for (const [height, p] of city.buildings) {
    if (height < 6.4) continue
    const { area } = extent(p)
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const a = area < 0 ? j : i,
        b = area < 0 ? i : j
      const x = p[a],
        z = p[a + 1],
        dx = p[b] - x,
        dz = p[b + 1] - z
      const len = Math.hypot(dx, dz)
      if (len < 3.8) continue
      const right = cell(Math.max(x, p[b]) + maxDistance)
      const bottom = cell(Math.max(z, p[b + 1]) + maxDistance)
      // Share one edge across occupied cells so all its tenants compete for the same bays.
      let e: Edge | undefined
      for (let X = cell(Math.min(x, p[b]) - maxDistance); X <= right; X++) {
        for (let Z = cell(Math.min(z, p[b + 1]) - maxDistance); Z <= bottom; Z++) {
          const bin = edges.get(grid(X, Z))
          if (!bin) continue
          e ??= {
            x,
            z,
            dx: dx / len,
            dz: dz / len,
            len,
            top: Math.min(4.6, height * 0.49),
            ring: p,
            edge: j,
          }
          bin.push(e)
        }
      }
    }
  }
  const byEdge = new Map<Edge, Sign[]>()
  for (const [x, z, name, kind] of shops) {
    if (custom(x, z, name)) continue
    let best: Edge | undefined,
      u = 0,
      dist = maxDistance
    for (const e of edges.get(grid(cell(x), cell(z))) ?? []) {
      const t = clamp((x - e.x) * e.dx + (z - e.z) * e.dz, 1.8, e.len - 1.8)
      const d = Math.hypot(x - e.x - t * e.dx, z - e.z - t * e.dz)
      if (d < dist) {
        dist = d
        best = e
        u = t
      }
    }
    if (!best) continue
    let row = byEdge.get(best)
    if (!row) {
      row = []
      byEdge.set(best, row)
    }
    if (row.some((s) => Math.abs(s.u - u) < 2.75)) continue
    row.push({
      edge: best,
      u,
      name,
      kind,
      width: 0,
      px: best.x + best.dx * u,
      pz: best.z + best.dz * u,
      start: 0,
      end: 0,
    })
  }
  const result: Sign[] = []
  for (const [e, row] of byEdge) {
    row.sort((a, b) => a.u - b.u)
    row.forEach((s, i) => {
      const l = i ? s.u - row[i - 1].u : 2 * s.u
      const r = i + 1 < row.length ? row[i + 1].u - s.u : 2 * (e.len - s.u)
      s.width = Math.min(9.5, l - 0.2, r - 0.2, 3.7 + s.name.length * 0.22)
      const radius = Math.min(6, Math.max(3.13, s.width * 0.77))
      s.start = s.u - Math.min(l / 2, radius)
      s.end = s.u + Math.min(r / 2, radius)
      result.push(s)
    })
  }
  return result
}
export type Bay = { start: number; end: number; tile: number; name: string }
export type Uses = Map<number[], Map<number, Bay[]>>
// Reuse the edge allocation from the business survey. Split the wall at
// neighbours' midpoints, limiting each window to a single commercial unit.
export function streetUses(signs: Sign[]): Uses {
  const result: Uses = new Map()
  for (const sign of signs) {
    const { edge: e, name, kind, start, end, px, pz } = sign
    const walls = result.get(e.ring) ?? new Map<number, Bay[]>()
    const row = walls.get(e.edge) ?? []
    const rand = random(px * 81 + pz * 16)
    const tile =
      kind === 'market' || kind === 'pharmacy'
        ? 27
        : kind === 'salon' || kind === 'shop'
          ? 29
          : kind === 'hotel'
            ? S.lobby
            : kind === 'cafe'
              ? S.cafe
              : kind === 'bar'
                ? S.bar
                : [30, 28, S.cafe, S.bar][Math.floor(rand() * 4)]
    row.push({ start, end, tile, name })
    walls.set(e.edge, row)
    result.set(e.ring, walls)
  }
  return result
}
const palette = [
  '#302c29',
  '#26393c',
  '#66412a',
  '#4f2421',
  '#283734',
  '#282931',
  '#8b4434',
  '#2e3133',
  '#c6b596',
]
function lettering(ctx: CanvasRenderingContext2D, sign: Sign, index: number) {
  const { name, px, pz, kind } = sign
  const rng = random(px + pz * 231)
  let bg = palette[Math.floor(rng() * palette.length)]
  let ink = rng() > 0.44 ? '#f9f3de' : '#f3d59d'
  let type = rng() < 0.43 ? 'bold 48px Georgia' : '600 45px Arial'
  if (bg === '#c6b596') ink = '#282521'
  if (/starbucks/i.test(name)) bg = '#14392d'
  if (/tim hortons/i.test(name)) {
    bg = '#b22026'
    ink = 'white'
    type = 'italic bold 49px Georgia'
  }
  if (/subway/i.test(name)) {
    bg = '#0a6032'
    ink = '#ffdf4a'
  }
  if (/pizza pizza/i.test(name)) {
    bg = '#e55b17'
    ink = 'white'
  }
  if (/pharmacy|market/.test(kind)) type = 'bold 45px Arial'
  ctx.save()
  ctx.translate((index % 4) * 512, Math.floor(index / 4) * 64)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 512, 64)
  const light = ctx.createLinearGradient(0, 0, 0, 64)
  light.addColorStop(0, '#0009')
  light.addColorStop(0.23, '#fff1')
  light.addColorStop(0.89, '#0002')
  light.addColorStop(1, '#0008')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, 512, 64)
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowBlur = 3
  ctx.shadowColor = '#0009'
  ctx.shadowOffsetY = 2
  ctx.font = type
  const label = rng() > 0.55 ? name.toUpperCase() : name
  ctx.fillText(label, 256, 35, 457)
  ctx.restore()
}
export function createSignage(signs: Sign[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  const ctx = context2D(canvas)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mat = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xada292, roughness: 0.48 })
  const group = new T.Group()
  let px = Infinity,
    pz = Infinity
  function update(x: number, z: number, h: number) {
    group.visible = h < 82
    if (!group.visible || Math.hypot(x - px, z - pz) < 54) return
    px = x
    pz = z
    const d = (s: Sign) => (s.px - x) ** 2 + (s.pz - z) ** 2
    const local = signs
      .filter((s) => d(s) < 163 ** 2)
      .sort((a, b) => d(a) - d(b))
      .slice(0, 64)
    const batch = new Batch()
    local.forEach((s, i) => {
      const { edge: e, width: w, px: X, pz: Z } = s
      const h = clamp(w * 0.126, 0.58, 0.94),
        top = e.top - 0.14
      const a = X - e.dz * 0.23,
        b = Z + e.dx * 0.23
      lettering(ctx, s, i)
      batch.wall(
        a - (e.dx * w) / 2,
        b - (e.dz * w) / 2,
        a + (e.dx * w) / 2,
        b + (e.dz * w) / 2,
        top - h,
        top,
        0xffffff,
        0,
        0.247,
        0.06,
        (i % 4) / 4 + 0.001,
        1 - (Math.floor(i / 4) + 1) / 16 + 0.001,
      )
    })
    if (group.children[0] instanceof T.Mesh) group.children[0].geometry.dispose()
    group.clear()
    if (local.length) {
      const mesh = batch.mesh(mat)
      mesh.geometry.setAttribute(
        'uv',
        new T.Float32BufferAttribute(
          batch.tiles.filter((_, i) => i % 3 !== 2),
          2,
        ),
      )
      group.add(mesh)
      map.needsUpdate = true
    }
  }
  return { group, update }
}
