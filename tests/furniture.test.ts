import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildFurniture, type Inventory, type SpeedData, streetIndex } from '../src/furniture.ts'
import { mapTile, bladeTile } from '../src/panels.ts'
import { places } from '../src/geo.ts'
import { islandKerb, createBeaver } from '../src/refuge.ts'
import { Batch } from '../src/mesh.ts'

const read = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const data: Inventory = read('streets')
const limits: SpeedData = read('speeds')
test('King and Bay uses only the street plates attached to its custom signal posts', () => {
  const { hash } = streetIndex(data, limits)
  const duplicates = [...hash.values()]
    .flat()
    .filter(({ kind, pos: [x, z] }) => kind === 'blades' && Math.hypot(x + 565.7, z - 22.5) < 20)
  assert.equal(duplicates.length, 0)
})
test('The island rolls down at both crossings and the sculpture sits on the raised section', () => {
  const kerb = new Batch()
  islandKerb(kerb)
  assert.ok(kerb.coords.every(Number.isFinite))
  assert.ok(kerb.triangles.every((i) => i >= 0 && i < kerb.coords.length / 3))
  const lips = kerb.coords.filter((_, i) => i % 3 === 1)
  assert.ok(lips.some((y) => y < -0.085 && y > -0.095) && lips.some((y) => y > 0.003 && y < 0.007))
  const { geometry } = createBeaver()
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox
  assert.ok(bounds && geometry.index)
  assert.ok(bounds.min.y >= 0 && bounds.min.y < 0.008 && bounds.max.y > 1)
  assert.ok(bounds.min.x > -37.2 && bounds.max.x < -36.3 && bounds.min.z > 34.4 && bounds.max.z < 35.3)
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite))
  assert.ok(geometry.index.array.every((i) => i < geometry.attributes.position.count))
  assert.ok(geometry.index.count / 3 < 5000)
})
test('The municipal inventory spans the city and avoids duplicating the corner hydrants', () => {
  assert.ok(data.hydrants.length > 1900)
  assert.ok(data.rings.length > 6800)
  assert.ok(data.litter.length > 1300)
  assert.ok(data.shelters.length > 300)
  assert.ok(data.pillars.length > 180)
  assert.ok(data.blades.length > 1300)
  assert.ok(data.cycling.length > 600)
  assert.ok(limits.signs.length > 900)
  assert.ok(data.litter.some(([x, z]) => Math.hypot(x + 19.86, z - 40.17) < 0.5))
  assert.ok(
    data.pillars.some(([x, z, , name]) => Math.hypot(x + 32.83, z - 13.25) < 0.5 && name === 'Front St E'),
  )
  assert.ok(data.hydrants.every(([x, z]) => Math.hypot(x + 59.6, z - 17.84) > 1.8))
  assert.ok(limits.signs.every(([, , , n]) => [20, 30, 40, 50, 60].includes(n)))
  const [, y, , h] = mapTile(data.pillars.length - 1)
  const [, v, , t] = bladeTile(new Set(data.blades.map((r) => r[3])).size - 1)
  assert.ok(y + h <= 2048 && v + t <= 1480)
})
test('Every stop streams furniture in bounded batches with valid sign UVs', () => {
  const index = streetIndex(data, limits)
  for (const { x, z, label } of places) {
    const standard = buildFurniture(index, x, z, false)
    const mobile = buildFurniture(index, x, z, true)
    assert.ok(standard.solid.triangles.length > 500, label)
    assert.ok(standard.solid.triangles.length > mobile.solid.triangles.length, label)
    assert.ok(mobile.solid.triangles.length < 3 * 23500, `${label} ${mobile.solid.triangles.length / 3}`)
    assert.ok(standard.signs.triangles.length > 0, label)
    for (const m of Object.values(standard)) {
      assert.ok(m.coords.every(Number.isFinite))
      assert.ok(m.triangles.every((i) => i >= 0 && i < m.coords.length / 3))
    }
    assert.ok(standard.signs.tiles.every((v) => v >= 0 && v <= 1))
  }
})
test('Church refuge has its own sign and parking plate, the Esplanade has a painted cycle track', () => {
  const index = streetIndex(data, limits)
  const front = buildFurniture(index, -30, 35, true)
  assert.ok(front.maps.triangles.length > 0)
  assert.ok(front.paint.triangles.length === 0)
  const south = buildFurniture(index, 0, 175, true)
  assert.ok(south.paint.triangles.length > 90)
  for (const lamp of [50, 51, 52]) {
    const pixels = south.solid.tiles.filter((v, i) => i % 3 === 2 && v === lamp)
    assert.equal(pixels.length, 8, 'two independently hooded bicycle heads')
  }
})
