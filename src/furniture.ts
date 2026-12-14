import * as T from 'three'
import type { Walkable } from './geo.ts'
import { Batch, Surface as S } from './mesh.ts'
import { ao, bench, black, cycle, frame, hydrant, litter, metal, panel, type Place } from './kerb.ts'
import { bladeTile, mapTile, panels, speedTile } from './panels.ts'
import { cycleLanes, type Route } from './cycling.ts'

type Named = [...Place, string]
export type Inventory = {
  hydrants: Place[]
  litter: Place[]
  benches: Place[]
  rings: Place[]
  news: Place[]
  posters: Place[]
  pillars: Named[]
  shelters: Named[]
  blades: Named[]
  cycling: Route[]
}
export type SpeedData = { signs: [...Place, number, string][] }
type Kind = Exclude<keyof Inventory, 'cycling'> | 'speed'
type RecordAtKerb = { kind: Kind; pos: Place; code: number }
const widths = {
  hydrants: 0.36,
  litter: 1.056,
  benches: 1.728,
  rings: 0.415,
  pillars: 0.718,
  shelters: 3.6,
  news: 1.29,
  posters: 0.461,
}
const labelKey = (i: number, j: number) => i + 8192 * j
const cell = 48
// Keep position lookups bounded even when flying across the full map.
export function streetIndex(data: Inventory, limits: SpeedData, walk?: Walkable) {
  const names = [...new Set(data.blades.map((r) => r[3]))].sort()
  const hash = new Map<number, RecordAtKerb[]>()
  const obstacles: number[][] = []
  function add(kind: Kind, x: number, z: number, a: number, code = 0) {
    const key = labelKey(Math.floor(x / cell), Math.floor(z / cell))
    const list = hash.get(key) ?? []
    list.push({ kind, pos: [x, z, a], code })
    hash.set(key, list)
    if (kind === 'speed' || kind === 'blades') return
    const radius = widths[kind] * 0.5
    const p = frame(x, z, a)
    const depth = kind === 'pillars' ? 0.106 : kind === 'rings' ? 0.085 : 0.225
    const offset = kind === 'shelters' ? -0.423 : 0
    const polygon = [
      [-radius, -depth],
      [radius, -depth],
      [radius, depth],
      [-radius, depth],
    ].flatMap(([u, d]) => {
      const [x, , z] = p(u, 0, d + offset)
      return [x, z]
    })
    walk?.add(polygon)
    obstacles.push(polygon)
  }
  for (const kind of Object.keys(widths) as (keyof typeof widths)[]) {
    for (const [i, [x, z, a]] of data[kind].entries()) add(kind, x, z, a, i)
  }
  for (const [x, z, a, name] of data.blades) {
    // The custom financial district already attaches these to the signal posts.
    if (Math.hypot(x + 565.7, z - 22.5) < 20) continue
    add('blades', x, z, a, names.indexOf(name))
  }
  for (const [x, z, a, limit] of limits.signs) add('speed', x, z, a, limit)
  return { hash, cycling: data.cycling, names, obstacles }
}
type Index = ReturnType<typeof streetIndex>

function stops(b: Batch, g: Batch, signs: Batch, [x, z, a]: Place, near: boolean) {
  const p = frame(x, z, a)
  // Separate clear glazing, signed header, satin extrusions, roof and perch.
  for (const side of [-1, 1]) {
    const u = 1.67 * side
    b.box(...p(u, 1.167, -0.431), 0.089, 2.41, 0.078, metal, S.metal, a)
    b.box(...p(u, 1.167, 0.452), 0.058, 2.41, 0.077, metal, S.metal, a)
    g.quad(p(u, 0.207, -0.42), p(u, 0.207, 0.451), p(u, 2.27, 0.451), p(u, 2.27, -0.42), 0xbddadd)
    if (near) b.box(...p(u, 1.264, 0), 0.031, 0.046, 0.88, 0xddded9, 0, a)
  }
  b.box(...p(0, 2.328, 0), 3.722, 0.133, 1.362, 0x7c8181, S.metal, a)
  b.box(...p(0, 2.417, 0), 3.649, 0.069, 1.277, 0xb9c6bf, S.metal, a)
  b.box(...p(0, 2.245, -0.03), 2.934, 0.024, 0.262, 0xfff9ce, S.lamp, a)
  for (const u of [-0.834, 0.834]) {
    g.quad(
      p(u - 0.83, 0.18, -0.41),
      p(u + 0.83, 0.18, -0.41),
      p(u + 0.83, 2.35, -0.41),
      p(u - 0.83, 2.35, -0.41),
      0xaac4c9,
    )
    b.box(...p(u * 0.815, 0.218, -0.166), 0.084, 0.47, 0.16, metal, S.metal, a)
    if (near) for (const h of [1.21, 1.29]) b.box(...p(u, h, -0.408), 1.636, 0.036, 0.019, 0xc4c4c1, 0, a)
  }
  b.box(...p(0, 1.186, -0.409), 0.06, 2.364, 0.07, 0x787575, S.metal, a)
  b.box(...p(0, 0.454, -0.166), 1.78, 0.078, 0.329, 0x7b7268, S.metal, a)
  b.box(...p(-1.09, 2.246, 0.643), 0.655, 0.247, 0.09, 0x9a2122, S.metal, a)
  panel(signs, p, panels.transit, -1.09, 2.246, 0.69, 0.655, 0.247)
  if (near) {
    b.box(...p(0.989, 1.322, -0.355), 0.82, 1.645, 0.075, black, 0, a)
    panel(signs, p, Math.sin(x + z) > 0 ? panels.poster : panels.theatre, 0.989, 1.322, -0.316, 0.784, 1.61)
  }
}

function draw(
  { solid: b, signs, maps, glass, shadow }: Batches,
  { kind, pos, code }: RecordAtKerb,
  near: boolean,
  names: string[],
) {
  const [x, z, a] = pos,
    p = frame(x, z, a)
  if (kind !== 'blades' && kind !== 'speed')
    ao(shadow, p, widths[kind] * 1.46 + 0.4, kind === 'shelters' ? 1.97 : 1.16)
  switch (kind) {
    case 'hydrants':
      hydrant(b, p, near)
      break
    case 'benches':
      bench(b, p, a, near)
      break
    case 'rings':
      cycle(b, p, a, x, z, near)
      break
    case 'litter':
      litter(b, signs, shadow, pos, near)
      break
    case 'shelters':
      stops(b, glass, signs, pos, near)
      break
    case 'posters':
      b.rod(p(0, -0.136), p(0, 2.62), 0.062, 0.052, metal, S.metal)
      b.rod(p(0, 0.61), p(0, 2.184), 0.273, 0.264, 0x635c50, 0, near ? 12 : 6)
      for (const h of [0.592, 2.186]) b.rod(p(0, h), p(0, h + 0.074), 0.284, 0.281, black, S.metal)
      if (near)
        for (let j = 0; j < 4; j++) {
          const t = a + (j * Math.PI) / 2
          panel(
            signs,
            frame(x, z, t),
            j % 2 === 0 ? panels.poster : panels.theatre,
            0,
            1.44,
            0.278,
            0.445,
            1.308,
          )
        }
      break
    case 'news':
      for (const s of [-1, 1]) b.box(...p(0.615 * s, 0.516), 0.055, 1.063, 0.442, metal, S.metal, a)
      for (const [i, col] of [0x2d516f, 0x952c24, 0x344950].entries()) {
        const u = (i - 1) * 0.382
        b.box(...p(u, 0.518), 0.36, 0.907, 0.409, col, S.metal, a)
        b.box(...p(u, 0.661, 0.204), 0.303, 0.454, 0.034, 0x272628, 0, a)
        if (near) panel(signs, p, i === 1 ? panels.poster : panels.theatre, u, 0.665, 0.226, 0.273, 0.405)
      }
      break
    case 'pillars':
      b.box(...p(0, 1.245), 0.737, 2.52, 0.137, 0x303636, S.metal, a)
      b.box(...p(0, 0.312), 0.759, 0.628, 0.161, 0x515055, S.metal, a)
      for (const s of [-1, 1]) {
        b.box(...p(0.357 * s, 1.276), 0.034, 2.56, 0.181, 0x868581, S.metal, a)
        panel(maps, p, mapTile(code), 0, 1.524, s * 0.075, 0.681, 1.714, s < 0)
      }
      b.box(...p(0, 2.452), 0.734, 0.155, 0.169, 0xd9ddcf, 0, a)
      break
    case 'speed':
      b.box(...p(0, 2.467, 0.132), 0.482, 0.629, 0.024, metal, S.metal, a)
      panel(signs, p, speedTile(code), 0, 2.467, 0.146, 0.483, 0.629)
      if (near)
        for (const y of [2.23, 2.7])
          b.rod(p(0, y - 0.018), p(0, y + 0.018), 0.131, 0.131, 0x98988b, S.metal, 8)
      break
    case 'blades': {
      const w = Math.min(2.205, Math.max(1.272, names[code].length * 0.122 + 0.245))
      const u = w / 2 + 0.18
      b.box(...p(u, 3.917), w, 0.296, 0.042, metal, S.metal, a)
      b.box(...p(0.156, 3.913), 0.17, 0.096, 0.061, metal, S.metal, a)
      for (const s of [-1, 1]) panel(signs, p, bladeTile(code), u, 3.918, s * 0.023, w, 0.294, s < 0)
      if (near && Math.sin(x + z) > 0.3) {
        b.box(...p(0, 2.234, 0.163), 0.367, 0.392, 0.027, metal, S.metal, a)
        panel(signs, p, panels.nostop, 0, 2.234, 0.179, 0.367, 0.392)
      }
      break
    }
  }
}
type Batches = Record<'solid' | 'signs' | 'maps' | 'glass' | 'shadow' | 'paint', Batch>
export function buildFurniture(index: Index, x: number, z: number, low: boolean) {
  const parts: Batches = {
    solid: new Batch(),
    signs: new Batch(),
    maps: new Batch(),
    glass: new Batch(),
    shadow: new Batch(),
    paint: new Batch(),
  }
  const radius = low ? 73 : 131
  const detail = low ? 30 : 49
  for (let i = Math.floor((x - radius) / cell); i <= Math.floor((x + radius) / cell); i++)
    for (let j = Math.floor((z - radius) / cell); j <= Math.floor((z + radius) / cell); j++) {
      const items = index.hash.get(labelKey(i, j))
      if (!items) continue
      for (const item of items) {
        const d = Math.hypot(x - item.pos[0], z - item.pos[1])
        if (d > radius || (item.kind === 'rings' && d > detail * 1.63)) continue
        draw(parts, item, d < detail, index.names)
      }
    }
  cycleLanes(parts.paint, parts.solid, parts.signs, index.cycling, x, z, radius)
  return parts
}
async function texture(url: string) {
  const map = await new T.TextureLoader().loadAsync(url)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshLambertMaterial({ map })
}
function ambient() {
  const size = 32,
    bytes = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - 15.5, y - 15.5) / 15.5
      bytes[(y * size + x) * 4 + 3] = 139 * Math.max(0, 1 - r * r) ** 2.4
    }
  const map = new T.DataTexture(bytes, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
}
export function loadPanels() {
  return Promise.all([texture('/textures/signs.webp'), texture('/textures/to360.webp')])
}
export function createFurniture(
  index: Index,
  material: T.Material,
  [signs, maps]: Awaited<ReturnType<typeof loadPanels>>,
) {
  const group = new T.Group()
  group.name = 'Street furniture'
  const mats: Record<keyof Batches, T.Material> = {
    solid: material,
    paint: material,
    signs,
    maps,
    shadow: ambient(),
    glass: new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      opacity: 0.23,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  }
  let lastX = Infinity,
    lastZ = 0,
    previous = false
  function update(x: number, z: number, h: number, low: boolean) {
    group.visible = h < (low ? 47 : 98)
    if (!group.visible || (low === previous && Math.hypot(x - lastX, z - lastZ) < 17)) return
    lastX = x
    lastZ = z
    previous = low
    for (const mesh of [...group.children])
      if (mesh instanceof T.Mesh) {
        group.remove(mesh)
        mesh.geometry.dispose()
      }
    const parts = buildFurniture(index, x, z, low)
    for (const key of Object.keys(parts) as (keyof Batches)[]) {
      const part = parts[key]
      if (!part.triangles.length) continue
      const mesh = part.mesh(mats[key], key === 'solid')
      mesh.name = `Street ${key}`
      if (key === 'signs' || key === 'maps' || key === 'shadow') {
        const tile = mesh.geometry.getAttribute('tile')
        const uv = new Float32Array(tile.count * 2)
        for (let i = 0; i < tile.count; i++) {
          uv[2 * i] = tile.getX(i)
          uv[2 * i + 1] = tile.getY(i)
        }
        mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
      }
      group.add(mesh)
    }
  }
  return { group, update }
}
