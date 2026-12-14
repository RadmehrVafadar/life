import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, type Group, Mesh, MeshBasicMaterial, Texture } from 'three'
import { createBerczy, berczyObstacles } from '../src/berczy.ts'
import { createCorner, cornerObstacles } from '../src/corner.ts'
import { createFlatiron, flatironFootprint, flatironPatio, setOldTownDetail } from '../src/flatiron.ts'
import { type City, inside, places, Walkable } from '../src/geo.ts'
import { createRetail, worksFootprint } from '../src/retail.ts'

const survey: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))

// All four generators must run under Node for offline geometry inspection
// and produce the same valid indexed meshes as the browser build.
function check(group: Group, calls: number, budget: number) {
  assert.ok(group.children.length > 0 && group.children.length <= calls, group.name)
  let triangles = 0
  for (const mesh of group.children) {
    assert.ok(mesh instanceof Mesh)
    const geometry = mesh.geometry
    const vertices = geometry.getAttribute('position').count
    assert.ok(vertices > 0)
    for (const key of Object.keys(geometry.attributes)) {
      const a = geometry.getAttribute(key)
      assert.equal(a.count, vertices, key)
      assert.ok(a.array.every(Number.isFinite), key)
    }
    const index = geometry.index
    assert.ok(index)
    assert.equal(index.count % 3, 0)
    assert.ok(index.array.every((i: number) => i >= 0 && i < vertices))
    triangles += index.count / 3
  }
  assert.ok(triangles > 0 && triangles <= budget, group.name)
  return new Box3().setFromObject(group)
}

test('Gooderham respects the surveyed apex and stays within the geometry budget', () => {
  const bounds = check(createFlatiron(), 16, 90000)
  assert.ok(Math.abs(bounds.max.y - 30) < 0.01)
  assert.ok(survey.buildings.some(([h, r]) => h > 22 && h < 30 && inside(r, -84, 51)))
  assert.ok(inside(flatironFootprint.flat(), -84, 51))
})

test('Distance culling keeps the original index buffers and fully restores the street view', () => {
  for (const group of [createFlatiron(), createRetail(), createCorner()]) {
    const meshes = group.children.filter((m) => m instanceof Mesh)
    const indexed = meshes.map((m) => m.geometry.index)
    const full = indexed.reduce((n, i) => n + i.count, 0)
    const drawn = () => meshes.reduce((n, m) => n + m.geometry.drawRange.count, 0)
    setOldTownDetail(group, false)
    const far = drawn()
    assert.ok(far > 0 && far < full * 0.63, group.name)
    const versions = indexed.map((i) => i.version)
    setOldTownDetail(group, true)
    assert.equal(drawn(), full)
    setOldTownDetail(group, false)
    assert.equal(drawn(), far)
    for (const [j, m] of meshes.entries()) {
      assert.equal(m.geometry.index, indexed[j])
      assert.equal(m.geometry.index.version, versions[j])
    }
  }
})

test('The Front and Wellington fixtures, storefronts and park remain batched', () => {
  check(createCorner(), 6, 25000)
  check(createRetail(), 8, 35000)
  const fountain = check(createBerczy(new MeshBasicMaterial()), 4, 29000)
  assert.ok(fountain.max.y > 4 && fountain.max.y < 5)
  assert.ok(survey.buildings.some(([h, r]) => h === 7.5 && r.every((v, i) => v === worksFootprint[i])))
})

test('Shared street and window textures preserve bake geometry and stay inside their atlas cells', () => {
  const brick = new Texture(),
    rooms = new Texture()
  const pairs = [
    [createFlatiron(), createFlatiron(brick)],
    [createRetail(), createRetail(rooms, brick)],
  ]
  const quadrants = new Set<string>()
  for (const [bake, browser] of pairs) {
    assert.equal(browser.children.length, bake.children.length)
    let hasBrick = false
    for (const [j, mesh] of browser.children.entries()) {
      const other = bake.children[j]
      assert.ok(mesh instanceof Mesh && other instanceof Mesh)
      for (const name of ['position', 'normal'])
        assert.deepEqual(mesh.geometry.getAttribute(name).array, other.geometry.getAttribute(name).array)
      assert.deepEqual(mesh.geometry.index.array, other.geometry.index.array)
      if (mesh.material.map === brick) hasBrick = true
      if (mesh.material.map !== rooms) continue
      const uv = mesh.geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i += 4) {
        const cell = (k: number) => [Math.floor(uv.getX(k) * 2), Math.floor(uv.getY(k) * 2)].join(',')
        quadrants.add(cell(i))
        for (let j = 0; j < 4; j++) {
          assert.ok(uv.getX(i + j) > 0 && uv.getX(i + j) < 1 && uv.getY(i + j) > 0 && uv.getY(i + j) < 1)
          assert.equal(cell(i + j), cell(i))
        }
      }
    }
    assert.ok(hasBrick)
  }
  assert.equal(quadrants.size, 4)
})

test('Furniture and the fountain block movement while pedestrian approaches stay open', () => {
  const walk = new Walkable(survey.bounds)
  for (const ring of [
    flatironFootprint.flat(),
    flatironPatio.flat(),
    worksFootprint,
    ...cornerObstacles,
    ...berczyObstacles,
  ]) {
    assert.ok(ring.length >= 6 && ring.length % 2 === 0 && ring.every(Number.isFinite))
    walk.add(ring)
  }
  for (const [x, z] of [
    [-84, 51],
    [-67, 10],
    [-37.61, 32.14],
    [-37.4, 33.92],
    [-79.25, 24.1],
    [-70.24, 20.16],
    [-59.6, 17.84],
    [-156.46, 95.55],
    [-140.3, 83.2],
  ]) {
    assert.ok(walk.blocked(x, z))
  }
  const spawn = places.find((p) => p.label === 'Gooderham Building')
  assert.ok(spawn)
  for (const [x, z] of [
    [spawn.x, spawn.z],
    [-57, 43],
    [-34.2, 36.99],
    [-34.1, 28.51],
    [-167, 100.87],
    [-148, 98.77],
  ]) {
    assert.equal(walk.blocked(x, z), false)
  }
})
