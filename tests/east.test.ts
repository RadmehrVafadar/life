import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, LOD, Mesh, ShaderMaterial } from 'three'
import { createEast, eastFootprints, omitEast } from '../src/east.ts'
import { type City, extent, Walkable } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'

const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))

test('Front and Church replaces both north apartment blocks and retains the south warehouse', () => {
  const replacements = city.buildings.filter(([h, r]) => {
    const { x, z } = extent(r)
    return omitEast(x, z, h)
  })
  assert.deepEqual(
    replacements.map(([h]) => h).sort((a, b) => a - b),
    [4.4, 4.4, 11.3, 23.2, 23.2, 28.7, 28.7, 28.7, 28.7],
  )
  for (const [h, ring] of replacements) {
    if (h === 4.4)
      assert.ok(eastFootprints.some((r) => r.every((v, i) => v === ring[i]) && r.length === ring.length))
  }
  assert.equal(omitEast(49.15, 57.6, 14.4), false)
})

test('Both Front patios preserve the sidewalk and leave the Market Square passage open', () => {
  const walk = new Walkable(city.bounds)
  for (const ring of eastFootprints) walk.add(ring)
  assert.equal(walk.blocked(-30.2, 35.45), false)
  assert.equal(walk.blocked(-24, 5), true)
  assert.equal(walk.blocked(-24, 7.5), false)
  assert.equal(walk.blocked(-6, -6), false)
  assert.equal(walk.blocked(16.1, 19.65), true)
  for (let i = 2; i < 29; i++)
    assert.equal(walk.blocked(2.4 + i * 0.9104 - 1.32, 32.8 - i * 0.4136 - 2.9), false)
})

test('Market Square has projecting lights, recessed shops, one bake and a lighter distance mesh', () => {
  const block = createEast(new ShaderMaterial())
  const lod = block.children[0]
  assert.ok(lod instanceof LOD)
  assert.equal(lod.levels.length, 2)
  const counts = [0, 0]
  const kinds = new Set<number>()
  for (const [level, { object }] of lod.levels.entries()) {
    object.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return
      assert.equal(mesh.userData.bake, level === 0)
      for (const key of ['position', 'normal', 'tile', 'color'])
        assert.ok(mesh.geometry.getAttribute(key).array.every(Number.isFinite))
      const tiles = mesh.geometry.getAttribute('tile')
      for (let i = 0; i < tiles.count; i++) kinds.add(tiles.getZ(i))
      counts[level] += mesh.geometry.index.count / 3
    })
    const bounds = new Box3().setFromObject(object)
    assert.ok(Math.abs(bounds.max.y - 28.7) < 0.4)
    assert.ok(bounds.min.z < -112 && bounds.max.z > 50)
  }
  assert.ok(counts[0] < 32000 && counts[1] < 4800, counts.toString())
  for (const k of [Surface.darkGlass, Surface.towerLight, 43]) assert.ok(kinds.has(k))
  for (const k of [Surface.books, Surface.lobby, Surface.cafe, Surface.bar]) assert.ok(!kinds.has(k))
})
