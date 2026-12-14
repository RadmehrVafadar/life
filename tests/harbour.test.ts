import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, LOD, Mesh, MeshStandardMaterial, PerspectiveCamera } from 'three'
import { type City, extent, inside, places, Walkable } from '../src/geo.ts'
import { createHarbour, harbourFootprints, harbourTrees, omitHarbour } from '../src/harbour.ts'
import { Surface } from '../src/mesh.ts'

test('Simcoe WaveDeck has a dry, unobstructed promenade between two raised terraces', () => {
  const city: City = JSON.parse(readFileSync('public/data/city.json', 'utf8'))
  const walk = new Walkable(city.bounds)
  const replaced: number[] = []
  for (const [height, ring] of city.buildings) {
    const { x, z } = extent(ring)
    if (omitHarbour(x, z, height)) replaced.push(height)
    else walk.add(ring)
  }
  assert.deepEqual(
    replaced.sort((a, b) => a - b),
    [10.8, 12.5, 13.8, 19.2],
  )
  for (const ring of [...city.water, ...harbourFootprints]) walk.add(ring)
  const landing = places.find(({ label }) => label === 'Harbourfront')
  assert.ok(landing)
  assert.equal(walk.blocked(landing.x, landing.z), false)
  assert.equal(walk.blocked(-947.6, 1147), true)
  for (let u = -29; u <= 29; ++u) {
    assert.equal(walk.blocked(-915.4 + u * 0.956, 1097.13 - u * 0.293), false)
  }
  assert.equal(walk.blocked(-913.5, 1100.1), false)
  assert.equal(walk.blocked(-912.4, 1113), true)
  assert.equal(walk.blocked(-928.4, 1105.7), true)
  assert.equal(walk.blocked(-899.7, 1096.9), true)
  for (const [x, z] of harbourTrees)
    assert.equal(
      city.water.some((ring) => inside(ring, x, z)),
      false,
    )
})

test('Harbourfront extends Lake Ontario past the city cut and culls marina detail at a distance', () => {
  const root = createHarbour(new MeshStandardMaterial())
  root.updateMatrixWorld()
  const bounds = new Box3().setFromObject(root)
  assert.ok(bounds.max.z > 3900)
  let draws = 0
  let triangles = 0
  let waterBeyondCity = false
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    ++draws
    triangles += object.geometry.index.count / 3
    const { position, normal, color, tile } = object.geometry.attributes
    for (const attr of [position, normal, color, tile]) assert.ok(attr.array.every(Number.isFinite))
    for (let i = 0; i < tile.count; ++i) {
      if (tile.getZ(i) === Surface.water && position.getZ(i) > 2600) waterBeyondCity = true
    }
  })
  assert.ok(waterBeyondCity)
  assert.ok(draws <= 4, String(draws))
  assert.ok(triangles < 15000, String(triangles))
  const marina = root.children.find((o) => o instanceof LOD)
  assert.ok(marina instanceof LOD)
  const camera = new PerspectiveCamera()
  for (const [x, z, level] of [
    [-912.5, 1095.3, 0],
    [0, 0, 1],
  ]) {
    camera.position.set(x, 1.67, z)
    camera.updateMatrixWorld()
    marina.update(camera)
    assert.equal(marina.getCurrentLevel(), level)
  }
})
