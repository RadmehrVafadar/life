import * as T from 'three'
import { random, type City } from './geo.ts'
import { Batch, type Vec } from './mesh.ts'
import type { Surfaces } from './surfaces.ts'

// The point survey has no trees on this section of Front. Add the two
// visible lines of street trees by the heritage façades and the park edge.
export const frontTrees: [number, number, number][] = [
  [-83.3, 84.4, 6.8],
  [-94, 91.3, 7.2],
  [-109.3, 101.4, 6.8],
  [-125.8, 112.6, 7.5],
  [-136.8, 119.2, 6.1],
  [-149.8, 128.2, 7.9],
  [-167.2, 139.1, 9.6],
  [-183.8, 150.1, 9.3],
  [-198.5, 160.8, 8.5],
  [-113.4, 70.8, 10.7],
  [-121.4, 76.4, 9.6],
  [-138, 86, 11.3],
  [-158, 100.4, 11.5],
  [-187, 120.5, 10.8],
]

// Loft several foliage clusters around a branching trunk. Far trees use two
// crossing clusters, so flight never depends on a camera-facing cutout.
export function createCanopy(city: City, state: Surfaces) {
  const group = new T.Group()
  const leaves = new T.MeshLambertMaterial({
    map: state.foliage,
    alphaTest: 0.43,
    side: T.DoubleSide,
    vertexColors: true,
  })
  let lastX = Infinity,
    lastZ = Infinity
  let previous = -1
  function update(x: number, z: number, height: number, low: boolean) {
    const distance = height > 110 ? (low ? 250 : 540) : low ? 155 : 311
    if (previous === distance && Math.hypot(x - lastX, z - lastZ) < 49) return
    lastX = x
    lastZ = z
    previous = distance
    for (const mesh of [...group.children]) {
      if (mesh instanceof T.Mesh) {
        group.remove(mesh)
        mesh.geometry.dispose()
      }
    }
    const wood = new Batch(),
      green = new Batch()
    for (const [a, b, h0] of city.trees) {
      const range = Math.hypot(a - x, b - z)
      if (range > distance) continue
      const rng = random(a * 104 + b)
      const h = T.MathUtils.clamp(h0, 4.4, 19)
      const close = range < (low ? 50 : 101) && height < 52
      const trunk: Vec = [a + (rng() - 0.5) * 0.36, h * 0.42, b + (rng() - 0.5) * 0.45]
      const t = h * 0.015 + 0.03
      wood.rod([a, -0.17, b], trunk, t, t * 0.56, 0x55443a, 0, close ? 7 : 3)
      const tint = [0xafbb95, 0xe7b963, 0xbbce98, 0xb0c9ac, 0xd3c87e][Math.floor(rng() * 5)]
      const spin = rng() * 6.28
      const width = h * (0.56 + rng() * 0.19)
      const clusters = close ? 9 : 2
      for (let i = 0; i < clusters; i++) {
        const angle = spin + i * (close ? 2.4 : Math.PI / 2)
        const rad = close ? width * (0.15 + rng() * 0.22) : 0
        const X = trunk[0] + rad * Math.cos(angle),
          Z = trunk[2] + rad * Math.sin(angle)
        const Y = h * (close ? 0.57 + rng() * 0.28 : 0.655)
        if (close && i < 5) wood.rod([a, h * 0.31, b], [X, Y, Z], t * 0.57, 0.029, 0x514033, 0, 4)
        const span = width * (close ? 0.24 + rng() * 0.08 : 0.47),
          dy = h * (close ? 0.195 : 0.333)
        const dx = span * Math.cos(angle + 1.37),
          dz = span * Math.sin(angle + 1.37)
        const lean = close ? (rng() - 0.5) * 0.96 : 0
        const rx = lean * dz,
          rz = -lean * dx
        green.quad(
          [X - dx - rx, Y - dy, Z - dz - rz],
          [X + dx - rx, Y - dy, Z + dz - rz],
          [X + dx + rx, Y + dy, Z + dz + rz],
          [X - dx + rx, Y + dy, Z - dz + rz],
          tint,
        )
      }
    }
    if (wood.triangles.length) group.add(wood.mesh(state.material, true))
    if (green.triangles.length) {
      const crowns = green.mesh(leaves, true)
      const tile = crowns.geometry.getAttribute('tile')
      const uv = new Float32Array(tile.count * 2)
      for (let i = 0; i < tile.count; i++) {
        uv[i * 2] = tile.getX(i)
        uv[i * 2 + 1] = tile.getY(i)
      }
      crowns.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
      group.add(crowns)
    }
  }
  return { group, update }
}
