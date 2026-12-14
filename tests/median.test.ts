import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { type BufferGeometry, Mesh, MeshBasicMaterial, Texture } from 'three'
import { type City, extent, inside, type Paving, Walkable } from '../src/geo.ts'
import { createMedian, medianFootprints, medianTrees } from '../src/median.ts'
import { trafficPoses } from '../src/traffic.ts'
import { createTransit } from '../src/transit.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = load('city'),
  paving: Paving = load('paving')

test('Front Street planting, trailer and barrier geometry is finite and batched', () => {
  const fixture = createMedian(new MeshBasicMaterial(), new Texture())
  assert.equal(fixture.children.length, 3)
  const foliage = fixture.getObjectByName('Front hedgerow')
  assert.ok(foliage instanceof Mesh && foliage.castShadow)
  let triangles = 0
  for (const part of fixture.children) {
    assert.ok(part instanceof Mesh)
    const { index, attributes } = part.geometry as BufferGeometry
    assert.ok(index?.count)
    triangles += index.count / 3
    const count = attributes.position.count
    for (const v of Object.values(attributes)) {
      assert.equal(v.count, count)
      assert.ok(v.array.every(Number.isFinite))
    }
    for (const i of index.array) assert.ok(i < count)
  }
  assert.ok(triangles < 9500)
})

test('planted beds and trailer fit between the surveyed lanes and preserve access to the refuge', () => {
  const road = paving.roads.filter(([r]) => {
    const b = extent(r)
    return b.left < 90 && b.right > -36 && b.top < 46 && b.bottom > -42
  })
  const obstacles = new Walkable(city.bounds)
  for (const r of medianFootprints) obstacles.add(r)
  assert.ok(!obstacles.blocked(-30.2, 35.45) && !obstacles.blocked(-25.7, 32.8))
  for (const [x, z] of medianTrees) assert.ok(medianFootprints.slice(0, 6).some((r) => inside(r, x, z)))
  for (const r of medianFootprints.slice(0, 7)) {
    for (let i = 0; i < r.length; i += 2) {
      const x = r[i],
        z = r[i + 1]
      assert.ok(
        !road.some(([outer, ...holes]) => inside(outer, x, z) && !holes.some((h) => inside(h, x, z))),
      )
    }
  }
})

test('parking and moving traffic clear the median and the Duke’s curb barriers', () => {
  const parking = new Walkable(city.bounds)
  createTransit(city, paving, new MeshBasicMaterial(), parking, load('streets').cycling)
  const obstacles = new Walkable(city.bounds)
  for (const ring of medianFootprints) {
    obstacles.add(ring)
    const { x, z } = extent(ring)
    assert.ok(!parking.blocked(x, z))
    for (let j = 0; j < ring.length; j += 2) assert.ok(!parking.blocked(ring[j], ring[j + 1]))
  }
  for (let i = 0; i <= 440; i++)
    for (const car of trafficPoses(i / 10, 20, 10, 85)) {
      const c = Math.cos(car.angle),
        s = Math.sin(car.angle)
      for (const u of [-2.56, -1.26, 0, 1.26, 2.56])
        for (const v of [-1.09, 0, 1.09]) {
          const x = car.x + u * c - v * s,
            z = car.z + u * s + v * c
          assert.ok(!obstacles.blocked(x, z), `car ${car.id} at ${i / 10}s`)
        }
    }
})
