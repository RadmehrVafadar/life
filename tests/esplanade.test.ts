import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { arcade } from '../src/arcade.ts'
import type { Route } from '../src/cycling.ts'
import { createEsplanade, esplanadeObstacles } from '../src/esplanade.ts'
import { type City, distanceToSegment, inside, type Paving, Walkable } from '../src/geo.ts'

test('The 1 Church staging keeps its feet on the sidewalk and the cycleway clear', () => {
  const read = (name: string) =>
    JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
  const paving: Paving = read('paving')
  const routes: Route[] = read('streets').cycling.filter(
    (r: Route) => r[5] === 'double' && distanceToSegment(27, 165, r[0], r[1], r[2], r[3]) < 28,
  )
  assert.equal(routes.length, 2)
  assert.ok(esplanadeObstacles.length >= 20)
  for (const ring of esplanadeObstacles) {
    assert.ok(ring.length >= 6 && ring.every(Number.isFinite))
    for (let j = 0; j < ring.length; j += 2) {
      const x = ring[j],
        z = ring[j + 1]
      for (const [a, b, c, d, half] of routes)
        assert.ok(distanceToSegment(x, z, a, b, c, d) > half, `bike lane near ${x},${z}`)
      assert.ok(
        paving.sidewalks.some(([r, ...holes]) => inside(r, x, z) && !holes.some((h) => inside(h, x, z))),
        `off sidewalk at ${x},${z}`,
      )
    }
  }
  const city: City = read('city')
  const walk = new Walkable(city.bounds)
  for (const [h, r] of city.buildings) walk.add(arcade(h, r)?.footprint ?? r)
  for (const r of esplanadeObstacles) walk.add(r)
  assert.ok(walk.blocked(7.86, 184.34), 'painted cabinet')
  assert.ok(walk.blocked(15.52, 173.43), 'arcade column')
  const path = [
    [9.85, 185.6],
    [9.44, 183.5],
    [8.86, 181.66],
    [9.22, 179.61],
    [10.3, 178.16],
    [11.9, 178.04],
    [13.8, 175.78],
    [15.2, 174.54],
    [26.5, 167.03],
    [28.02, 166.45],
  ]
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1],
      [a, b] = path[i]
    for (let j = 0; j <= 80; j++) {
      const u = x + ((a - x) * j) / 80,
        v = z + ((b - z) * j) / 80
      assert.ok(!walk.blocked(u, v), `covered path at ${u},${v}`)
    }
  }
})

test('The safety mesh sits above head height and the whole arcade uses fewer than 6,000 triangles', () => {
  const shared = new T.MeshBasicMaterial()
  const group = createEsplanade(shared)
  let triangles = 0,
    draws = 0
  group.traverseVisible((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const geo: T.BufferGeometry = obj.geometry
    const vertices = geo.attributes.position.count
    for (const a of Object.values(geo.attributes)) {
      assert.equal(a.count, vertices)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(geo.index)
    assert.ok(geo.index.array.every((i) => i < vertices))
    triangles += geo.index.count / 3
    draws++
  })
  assert.ok(triangles > 2000 && triangles < 6000, `${triangles} triangles`)
  assert.ok(draws <= 4)
  const net = group.getObjectByName('Orange safety mesh')
  assert.ok(net instanceof T.Mesh && net.material.transparent && !net.material.depthWrite)
  const bounds = new T.Box3().setFromObject(net)
  assert.ok(bounds.min.y > 3 && bounds.max.y > 4)
  const range = new T.Box3().setFromObject(group)
  assert.ok(range.max.x > 57 && range.min.x < 8)
  assert.ok(range.max.y < 5)
})
