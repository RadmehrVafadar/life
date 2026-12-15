import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Plane, Raycaster, Vector3 } from 'three'
import { inside, type City, type Paving } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
import { createQueenBridge } from '../src/queen.ts'

const bridge = createQueenBridge(new MeshBasicMaterial({ side: DoubleSide }))
const bounds = new Box3().setFromObject(bridge)
function underside(x: number, z: number) {
  const ray = new Raycaster(new Vector3(x, 0, z), new Vector3(0, 1, 0))
  return ray.intersectObject(bridge)[0]?.distance
}

test('The Queen Street bridge meets both survey walls and clears the tracks, signals and sidewalks', () => {
  const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
  const paving: Paving = JSON.parse(
    readFileSync(new URL('../public/data/paving.json', import.meta.url), 'utf8'),
  )
  // The facade edges are skewed relative to the axis of the crossing.
  for (const [x, z] of [
    [-549.52, -399.26],
    [-547.33, -365.65],
  ]) {
    for (const u of [-1.85, 0, 1.85]) {
      const y = underside(x + u, z - 0.29 * u)
      assert.ok(y && city.buildings.some(([h, r]) => h > y && inside(r, x + u, z - 0.29 * u)))
    }
  }
  // Follow OSM way 34587373 across Queen, including both tram tracks.
  for (let i = 0; i <= 32; i++) {
    const y = underside(-549.7 + (2.09 * i) / 32, -399.04 + (31.47 * i) / 32)
    assert.ok(y && y > 7.5 && y < 9)
  }
  assert.ok(bounds.min.y > 7.5)
  for (const [x, z, kind] of paving.poles) {
    if (x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z) continue
    const y = underside(x, z)
    assert.ok(!y || y > (kind === 'signal' ? 7.31 : 8.85))
  }
})

test('Bronze ribs, luminous soffit and clear panes share two compact batches', () => {
  const [frame, panes] = bridge.children
  assert.equal(bridge.children.length, 2)
  assert.ok(frame instanceof Mesh && panes instanceof Mesh)
  assert.ok(frame.castShadow && !panes.castShadow)
  assert.ok(panes.material.transparent && !panes.material.depthWrite && panes.material.forceSinglePass)
  assert.ok(frame.geometry.index.count + panes.geometry.index.count < 3 * 4500)
  const tile = frame.geometry.attributes.tile
  const surfaces = new Set(Array.from({ length: tile.count }, (_, i) => tile.getZ(i)))
  for (const kind of [Surface.metal, Surface.lamp, Surface.towerLight]) assert.ok(surfaces.has(kind))
  for (const mesh of [frame, panes]) {
    const { normal, position } = mesh.geometry.attributes
    assert.ok(position.array.every(Number.isFinite))
    for (let i = 0; i < normal.count; i++) {
      const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
      assert.ok(Math.abs(length - 1) < 1e-5)
    }
  }
})

test('The clear panes meet the sloping deck on both sides of the crossing', () => {
  const panes = bridge.children[1]
  assert.ok(panes instanceof Mesh)
  const { position } = panes.geometry.attributes
  const deck = new Plane().setFromCoplanarPoints(
    new Vector3(-1.1, 8.78, -16.9),
    new Vector3(1.1, 9.68, 16.9),
    new Vector3(-0.1, 8.78, -17.19),
  )
  const p = new Vector3()
  const edges = [new Box3(), new Box3()]
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const height = deck.distanceToPoint(p)
    assert.ok(height >= -0.001)
    if (height < 0.001) edges[p.x < 0 ? 0 : 1].expandByPoint(p)
  }
  for (const edge of edges) assert.ok(edge.min.z < -16 && edge.max.z > 16)
})
