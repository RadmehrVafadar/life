import assert from 'node:assert/strict'
import test from 'node:test'
import { LOD, Mesh, MeshStandardMaterial } from 'three'
import { civicFootprints, createCivic, omitCivic } from '../src/civic.ts'
import { createFinancial, financialFootprints } from '../src/financial.ts'
import { inside, places } from '../src/geo.ts'
import { createMarket, marketFootprints, omitMarket } from '../src/market.ts'
import { Surface } from '../src/mesh.ts'

test('The Toronto sign has separate illuminated faces on each letter and both end emblems', () => {
  const hall = createCivic(new MeshStandardMaterial()).children[1]
  assert.ok(hall instanceof LOD)
  const square = hall.levels[0].object.children[0]
  assert.ok(square instanceof Mesh)
  const { position, tile, normal } = square.geometry.attributes
  const centers = [-16.05, -12.85, -9.9, -6.95, -4, -1.05, 1.9, 4.85, 8.03]
  const faces = new Set<number>()
  const officeLights = new Set<number>()
  for (let i = 0; i < tile.count; i++) {
    if (tile.getZ(i) === Surface.towerLight && tile.getX(i) < 0.1) {
      officeLights.add(Math.sign(position.getX(i)))
    }
    if (tile.getZ(i) !== Surface.letterLight) continue
    const center = centers.findIndex((x) => Math.abs(x - position.getX(i)) < 1.47)
    assert.ok(center >= 0)
    assert.ok(Math.abs(normal.getZ(i)) > 0.99)
    assert.ok(position.getY(i) >= 0.5 && position.getY(i) <= 3.5)
    faces.add(center)
  }
  assert.equal(faces.size, centers.length)
  assert.deepEqual(officeLights, new Set([-1, 1]))
})

test('Civic landmarks keep the same height and fewer triangles at distance', () => {
  const group = createCivic(new MeshStandardMaterial())
  assert.equal(group.children.length, 2)
  for (const [i, landmark] of group.children.entries()) {
    assert.ok(landmark instanceof LOD)
    assert.equal(landmark.levels.length, 2)
    let nearCount = 0
    for (const [level, { object }] of landmark.levels.entries()) {
      const mesh = object.children[0]
      assert.ok(mesh instanceof Mesh)
      const geometry = mesh.geometry
      geometry.computeBoundingBox()
      assert.ok(Math.abs(geometry.boundingBox.max.y - [32.64, 99.5][i]) < 0.1)
      for (const attr of ['position', 'normal', 'color', 'tile']) {
        assert.ok(geometry.getAttribute(attr).array.every(Number.isFinite))
      }
      if (level === 0) {
        nearCount = geometry.index.count
        assert.equal(mesh.userData.bake, true)
      } else {
        assert.ok(geometry.index.count < nearCount / 4)
        assert.equal(mesh.userData.bake, false)
      }
    }
  }
})

test('Visitors arrive on clear ground, with the station and reflecting pool blocked', () => {
  const blocked = (x: number, z: number) => civicFootprints.some((ring) => inside(ring, x, z, 0.29))
  for (const label of ['Union Station', 'Nathan Phillips Square']) {
    const place = places.find((p) => p.label === label)
    assert.ok(place)
    assert.equal(blocked(place.x, place.z), false)
  }
  assert.equal(blocked(-593, 405), true)
  assert.equal(blocked(-814, -378), true)
  assert.equal(blocked(-864, -515), true)
  assert.equal(omitCivic(-829.85, -387.3, 4.4), true)
  assert.equal(omitCivic(-635, 316, 65.4), false)
})

test('The South Market clears Front Street and preserves its barrel roof in the far view', () => {
  const level = createMarket(new MeshStandardMaterial()).children[0]
  assert.ok(level instanceof LOD)
  assert.equal(level.levels.length, 2)
  for (const [i, { object }] of level.levels.entries()) {
    const mesh = object.children[0]
    assert.ok(mesh instanceof Mesh)
    mesh.geometry.computeBoundingBox()
    assert.ok(Math.abs(mesh.geometry.boundingBox.max.y - 23.45) < 0.01)
    assert.ok(mesh.geometry.index.count / 3 < (i === 0 ? 25000 : 3000))
    assert.ok(mesh.geometry.getAttribute('position').array.every(Number.isFinite))
    assert.equal(mesh.userData.bake, i === 0)
  }
  const place = places.find((p) => p.label === 'St. Lawrence Market')
  assert.ok(place)
  assert.equal(
    marketFootprints.some((r) => inside(r, place.x, place.z, 0.29)),
    false,
  )
  assert.equal(inside(marketFootprints[0], 137.3, 18.85), true)
  for (const h of [14.6, 18.5, 22.3]) assert.equal(omitMarket(137.3, 18.85, h), true)
  assert.equal(omitMarket(101.9, 75.5, 10.7), false)
})

test('King and Bay additions leave the intersection and the landing clear', () => {
  const place = places.find((p) => p.label === 'King & Bay')
  assert.ok(place)
  const blocked = (x: number, z: number) => financialFootprints.some((r) => inside(r, x, z, 0.29))
  assert.equal(blocked(place.x, place.z), false)
  assert.equal(blocked(-565.7, 22.5), false)
  const group = createFinancial(new MeshStandardMaterial(), () => 18.25)
  const mesh = group.children[0]
  assert.ok(mesh instanceof Mesh)
  assert.ok(mesh.geometry.index.count / 3 < 24000)
  assert.ok(mesh.geometry.getAttribute('position').array.every(Number.isFinite))
})
