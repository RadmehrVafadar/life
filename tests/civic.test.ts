import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { LOD, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { civicFootprints, clipCivic, createCivic, omitCivic } from '../src/civic.ts'
import { createFinancial, financialFootprints } from '../src/financial.ts'
import { type City, extent, inside, places } from '../src/geo.ts'
import { createMarket, marketFootprints, omitMarket } from '../src/market.ts'
import { Surface } from '../src/mesh.ts'

test('The rail complex no longer inserts retail walls between the Union Station columns', () => {
  const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
  const overlaps: number[] = []
  for (const [h, raw] of city.buildings) {
    const { x, z } = extent(raw)
    if (omitCivic(x, z, h)) continue
    const r = clipCivic(h, raw)
    if (inside(raw, -598.05, 387.08)) {
      overlaps.push(h)
      assert.equal(inside(r, -598.05, 387.08), false, 'three metres inside the portico')
      assert.equal(inside(r, -593.26, 403.39), true, 'back of the main hall')
      assert.equal(clipCivic(h, r), r)
      const { area, x, z } = extent(r)
      assert.ok(area < 0 && area / extent(raw).area > 0.87)
      assert.equal(omitCivic(x, z, h), false, 'do not erase the rear rail complex')
      assert.ok(r.every(Number.isFinite))
    } else assert.equal(raw, r)
  }
  assert.deepEqual(
    overlaps.sort((a, b) => a - b),
    [9.6, 16.4],
  )
})

test('The Union forecourt keeps a clear central route between the stalls, clock and station doors', () => {
  const station = createCivic(new MeshStandardMaterial()).children[0]
  assert.ok(station instanceof LOD)
  const blocked = (u: number, v: number) => {
    const { x, z } = station.localToWorld(new Vector3(u, 0, v))
    return civicFootprints.some((ring) => inside(ring, x, z, 0.29))
  }
  for (let z = -4; z <= 18; z += 0.25) {
    for (const x of [-0.95, 0, 0.95]) assert.equal(blocked(x, z), false)
  }
  assert.ok(blocked(-3.72, 10.1), 'station clock')
  for (const side of [-1, 1]) {
    assert.ok(blocked(25.62 * side, 7.15), 'transit pylon')
    assert.ok(blocked(9.9 * side, 4.27), 'service counter')
    assert.ok(blocked(19.37 * side, 10.87), 'planter')
  }
  for (const [level, { object }] of station.levels.entries()) {
    const mesh = object.children[0]
    assert.ok(mesh instanceof Mesh)
    assert.ok(mesh.geometry.index.count / 3 < (level === 0 ? 20000 : 1600))
  }
})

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
