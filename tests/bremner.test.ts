import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as T from 'three'
import { bremnerFootprints, bremnerLamps, bremnerTrees, createBremner } from '../src/bremner.ts'
import { streetIndex } from '../src/furniture.ts'
import { type City, extent, inside, type Paving, type Point, Walkable } from '../src/geo.ts'
import { paths } from '../src/peoplePaths.ts'
import { createCanopy } from '../src/trees.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = load('city'),
  paving: Paving = load('paving')
const views: Point[] = [
  [-968, 755.2],
  [-969, 757],
  [-944, 750],
]

test('Bremner trees stay in surveyed sidewalk voids and leave racks, landing points and walkers clear', () => {
  const { obstacles } = streetIndex(load('streets'), load('speeds'))
  const wells = paving.sidewalks.flatMap(([_, ...holes]) => holes)
  const walk = new Walkable(city.bounds)
  assert.equal(bremnerFootprints.length, 19)
  for (const r of bremnerFootprints) {
    walk.add(r)
    assert.ok(bremnerTrees.some(([x, z]) => inside(r, x, z)))
    const { x, z } = extent(r)
    const well = wells.find((h) => inside(h, x, z))
    assert.ok(well)
    for (let j = 0; j < r.length; j += 2) assert.ok(inside(well, r[j], r[j + 1], 0.001))
  }
  for (const [x, z] of bremnerLamps) {
    assert.ok(!walk.blocked(x, z))
    assert.ok(paving.poles.some(([u, v]) => u === x && v === z))
  }
  for (const [x, z] of views) assert.ok(!walk.blocked(x, z))
  for (const [i, [x, z]] of bremnerTrees.entries()) {
    assert.ok(bremnerFootprints.some((r) => inside(r, x, z)))
    for (const [u, v] of [...city.trees, ...bremnerTrees.slice(0, i)])
      assert.ok(Math.hypot(x - u, z - v) > 4.8)
  }
  for (const r of obstacles) {
    const { x, z } = extent(r)
    if (x < -1080 || x > -880 || z < 700 || z > 810) continue
    for (let j = 0; j < r.length; j += 2)
      assert.ok(!bremnerFootprints.some((b) => inside(b, r[j], r[j + 1])))
  }
  const nearby = paths(city, paving, [...obstacles, ...bremnerFootprints])
  for (let t = 0; t < 135; t += 0.25) {
    const people = nearby(t, ...views[0], 0.69, 62)
    assert.ok(people.length > 8)
    for (const p of people) assert.ok(!walk.blocked(p.x, p.z))
  }
})

test('the planter and flower batches keep the tower shaft, decks and antenna visible in both detail modes', () => {
  const foliage = new T.Texture()
  const beds = createBremner(new T.MeshBasicMaterial(), foliage)
  assert.equal(beds.children.length, 2)
  let triangles = 0
  for (const child of beds.children) {
    assert.ok(child instanceof T.Mesh)
    const { index, attributes } = child.geometry as T.BufferGeometry
    assert.ok(index?.count)
    triangles += index.count / 3
    for (const attr of Object.values(attributes)) {
      assert.equal(attr.count, attributes.position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
  }
  assert.ok(triangles < 5500)
  const trees = createCanopy(
    { trees: bremnerTrees },
    { foliage, uniforms: { uTime: { value: 0 }, uDay: { value: 1 } } },
  )
  const cast = new T.Raycaster()
  for (const [x, z] of views)
    for (const low of [true, false]) {
      trees.update(x, z, 1.67, low)
      const eye = new T.Vector3(x, 1.67, z)
      for (const y of [2, 5, 8, 13, 20, 35, 50, 80, 105, 150, 190, 222, 300, 350, 380, 500, 535]) {
        const direction = new T.Vector3(-1114.35, y, 696.3).sub(eye).normalize()
        cast.set(eye, direction)
        const hit = cast.intersectObjects([trees.group, beds])[0]
        assert.ok(!hit, `Tower obscured at height ${y} from ${x},${z}`)
      }
    }
})
