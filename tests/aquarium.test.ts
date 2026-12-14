import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { aquariumFootprints, createAquarium, omitAquarium } from '../src/aquarium.ts'
import { type City, extent, inside, places } from '../src/geo.ts'

test('Only the three surveyed Aquarium tiers give way to the folded shell', () => {
  const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
  const removed = city.buildings.filter(([h, r]) => {
    const { x, z } = extent(r)
    return omitAquarium(x, z, h)
  })
  assert.deepEqual(
    removed.map(([h]) => h).sort((a, b) => a - b),
    [7.1, 13.2, 16.2],
  )
  const blocked = (x: number, z: number) => aquariumFootprints.some((r) => inside(r, x, z, 0.29))
  assert.ok(blocked(-1042.9, 715.15))
  assert.ok(blocked(-1082.9, 752.9), 'entrance stairs')
  assert.ok(!blocked(-1086.9, 757.2), 'open forecourt')
  assert.ok(!blocked(-1008.1, 739.7), 'clear plaza under the projecting south edge')
  assert.ok(!blocked(-989, 717), 'east service road')
  const cn = places.find((p) => p.label === 'CN Tower')
  assert.ok(cn && !blocked(cn.x, cn.z))
})

test('The southwest curtain wall, southeast sign and highest roof fold stay correctly located', () => {
  const shared = new T.MeshBasicMaterial({ side: T.DoubleSide })
  const group = createAquarium(shared)
  const bounds = new T.Box3().setFromObject(group)
  assert.ok(Math.abs(bounds.max.y - 16.2) < 0.1)
  assert.ok(bounds.min.x < -1090 && bounds.max.x > -995 && bounds.min.z < 644 && bounds.max.z > 759)
  const glass = group.getObjectByName('Aquarium curtain wall')
  assert.ok(glass instanceof T.Mesh && glass.material.transparent)
  const facade = new T.Box3().setFromObject(glass)
  assert.ok(facade.min.x < -1086 && facade.max.z > 753)
  const signs = group.getObjectByName("Ripley's Aquarium of Canada")
  assert.ok(signs instanceof T.Mesh)
  const letters = new T.Box3().setFromObject(signs)
  assert.ok(letters.max.x > -997 && letters.max.z > 756 && letters.min.z < 717)
  // Cast through the sign centres. A fascia or soffit projecting through
  // the letters must fail even if the building bounds stay unchanged.
  for (const [i, x, z] of [
    [0, -1094, 769],
    [1, -1094, 769],
    [2, -1094, 769],
    [3, -1030, 769],
    [4, -947, 791],
  ]) {
    const target = new T.Vector3()
    for (let j = 4; j < 8; j++)
      target.add(new T.Vector3().fromBufferAttribute(signs.geometry.attributes.position, i * 8 + j))
    const origin = new T.Vector3(x, 1.7, z)
    const direction = target.multiplyScalar(0.25).sub(origin).normalize()
    const hits = new T.Raycaster(origin, direction).intersectObjects(group.children)
    assert.ok(hits[0]?.object === signs, `sign ${i} behind facade`)
  }
  let calls = 0,
    triangles = 0
  group.traverseVisible((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const g: T.BufferGeometry = obj.geometry
    const n = g.attributes.position.count
    assert.ok(g.index)
    assert.ok(g.index.array.every((i) => i < n))
    for (const a of Object.values(g.attributes)) {
      assert.equal(a.count, n)
      assert.ok(a.array.every(Number.isFinite))
    }
    calls++
    triangles += g.index.count / 3
  })
  assert.ok(calls <= 6 && triangles < 10000, `${calls} draws, ${triangles} triangles`)
})
