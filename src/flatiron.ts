import { type BufferGeometry, type Group, Mesh, Vector3, type Texture } from 'three'
import { elevation, mansard, turret } from './flatiron/elevations.ts'
import { Fabric, Wall } from './flatiron/fabric.ts'
import { fireStair, patio, wellingtonStairs } from './flatiron/street.ts'

// Each material already has a single indexed batch. Put the broader faces
// first so distant instances skip small reveals, balusters and flowers while
// retaining the complete near model in the same GPU buffers.
const farCounts = new WeakMap<BufferGeometry, [number, number]>()

function distantFaces(geometry: BufferGeometry, width: number, coarse: boolean) {
  const cached = farCounts.get(geometry)
  if (cached !== undefined) return cached[coarse ? 1 : 0]
  const index = geometry.index
  if (!index) return Infinity
  const p = geometry.getAttribute('position')
  const ix = index.array
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  function partition(limit: number, threshold: number) {
    let count = 0
    for (let i = 0; i < limit; i += 3) {
      a.fromBufferAttribute(p, ix[i])
      b.fromBufferAttribute(p, ix[i + 1])
      c.fromBufferAttribute(p, ix[i + 2])
      const ab = a.distanceToSquared(b)
      a.sub(c)
      b.sub(c)
      const longest = Math.max(ab, a.lengthSq(), b.lengthSq())
      if (a.cross(b).lengthSq() < longest * threshold * threshold) continue
      if (count !== i) {
        for (let k = 0; k < 3; k++) {
          const old = ix[count + k]
          ix[count + k] = ix[i + k]
          ix[i + k] = old
        }
      }
      count += 3
    }
    return count
  }
  const mid = partition(ix.length, width)
  const far = partition(mid, width * 2.05)
  farCounts.set(geometry, [mid, far])
  index.needsUpdate = true
  return coarse ? far : mid
}

export function setOldTownDetail(group: Group, detailed: boolean, coarse = false, cutoff = 0.056) {
  group.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return
    const g = mesh.geometry
    // Keep the tower shell and window glazing closed at every distance.
    const width = mesh.name === 'Gooderham stone' ? 0.072 : mesh.name === 'Gooderham metal' ? 0.038 : cutoff
    const count =
      detailed || mesh.name === 'Gooderham brick' || mesh.name === 'Gooderham room'
        ? (g.index?.count ?? Infinity)
        : distantFaces(g, width, coarse)
    g.setDrawRange(0, count)
  })
}

// Ground ring and roof elevations from City of Toronto 3D Massing in local metres.
export const flatironFootprint: [number, number][] = [
  [-65.033, 43.056],
  [-64.845, 43.479],
  [-64.785, 43.758],
  [-64.777, 44.166],
  [-64.862, 44.571],
  [-65.009, 44.902],
  [-65.28, 45.263],
  [-95.973, 65.819],
  [-104.215, 53.486],
  [-67.04, 42.239],
  [-66.657, 42.183],
  [-66.34, 42.198],
  [-65.911, 42.312],
  [-65.576, 42.488],
  [-65.263, 42.754],
]
const [front, sw, nw, wellington] = flatironFootprint.slice(6, 10)

export const flatironPatio: [number, number][] = [
  [1, 0],
  [18, 0],
  [18, 2.62],
  [1, 2.62],
].map(([u, d]) => {
  const [x, z] = sw
  const [tipX, tipZ] = front
  const dx = tipX - x,
    dz = tipZ - z,
    len = Math.hypot(dx, dz)
  return [x + (dx * u - dz * d) / len, z + (dz * u + dx * d) / len]
})

function roof(south: Wall, north: Wall, rear: Wall) {
  const w = rear.length
  rear.panel(0, w, -0.15, 21.49, 0, 'brick', 0xcdbeae, 0, 0.59, 1)
  rear.panel(0.32, w - 0.29, 1.14, 20.89, 0.039, 'mural')
  for (let i = 0; i < 4; i++) {
    const d = i * 0.476
    rear.block(d, w - d, 20.12 + d, 20.657 + d, -0.3, 0.12, 0xfad5ba, 'brick')
    rear.block(d - 0.034, w - d + 0.034, 20.64 + d, 20.73 + d, -0.31, 0.18, 0x664936)
    rear.book.quad(
      rear.point(w - d, 20.12 + d, -0.3),
      rear.point(d, 20.12 + d, -0.3),
      rear.point(d, 20.64 + d, -0.3),
      rear.point(w - d, 20.64 + d, -0.3),
      'stone',
      0x833e29,
    )
  }
  for (let i = 0; i < 4; i++) {
    const x = 2.17 + i * 3.62
    rear.block(x - 0.68, x + 0.68, 0, 1.27, 0, 0.17, 0x51382b)
    rear.panel(x - 0.59, x + 0.59, 0.082, 1.17, 0.181, 'glass', 0x2e312f)
  }
  for (const wall of [south, north]) {
    mansard(wall)
    const u = wall === south ? 8.45 : north.length - 8.45
    wall.block(u - 0.49, u + 0.49, 18.21, 22.45, -1.64, -0.12, 0xe1b8a2, 'brick')
    wall.block(u - 0.594, u + 0.594, 22.38, 22.59, -1.7, -0.046, 0x653d30)
    wall.block(u - 0.549, u + 0.549, 22.59, 22.68, -1.678, -0.083, 0x493f39)
  }
  rear.book.quad(
    south.point(0, 21.33, -1.13),
    south.point(south.length, 21.33, -1.13),
    north.point(0, 21.33, -1.13),
    north.point(north.length, 21.33, -1.13),
    'stone',
    0x514d4b,
  )
}

export function createFlatiron(street?: Texture) {
  const building = new Fabric()
  const south = Wall.straight(building, sw, front)
  const north = Wall.straight(building, wellington, nw)
  const rear = Wall.straight(building, nw, sw)
  const r = 1.818
  const cx = -66.587,
    cz = 43.999
  const angle = ([x, z]: number[]) => Math.atan2(z - cz, x - cx)
  const start = angle(front)
  const nose = new Wall(
    building,
    (u, y, z) => {
      const theta = start - u / r
      return new Vector3(cx + Math.cos(theta) * (r + z), y, cz + Math.sin(theta) * (r + z))
    },
    r * (start - angle(wellington)),
    0.155,
  )
  elevation(south, 'south')
  elevation(north, 'north')
  elevation(nose, 'turret')
  turret(nose, r)
  roof(south, north, rear)
  fireStair(south, south.length - 4.88)
  wellingtonStairs(north, (north.length * 9) / 13)
  patio(south, nose)
  // Register the architectural courses to the 22.9 m mansard and 30 m
  // surveyed apex, retaining the human-scale fittings at pavement level.
  for (const { points } of building.batches.values()) {
    for (let i = 1; i < points.length; i += 3) {
      const h = points[i]
      if (h > 21.33) points[i] = 22.9 + ((h - 21.33) * (30 - 22.9)) / (27.5108 - 21.33)
      else if (h > 3) points[i] = 3 + ((h - 3) * (22.9 - 3)) / (21.33 - 3)
    }
  }
  return building.build(street)
}
