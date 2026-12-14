import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Mesh, MeshStandardMaterial } from 'three'
import { extent, inside, type City } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
import { createWellington, omitWellington, wellingtonFootprints } from '../src/wellington.ts'

test('Gooderham Court replaces only its two tiers and leaves the driveway open', () => {
  const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
  const heights = city.buildings
    .filter(([h, r]) => {
      const { x, z } = extent(r)
      return omitWellington(x, z, h)
    })
    .map(([h]) => h)
    .sort((a, b) => a - b)
  assert.deepEqual(heights, [25, 29.5])
  const blocked = (x: number, z: number) => wellingtonFootprints.some((p) => inside(p, x, z, 0.29))
  assert.equal(blocked(-90, 23), true)
  assert.equal(blocked(-78, 13), false)
  assert.equal(blocked(-73, 27), false)
})

test('The court uses physical bay glazing and arched masonry in place of generic shop tiles', () => {
  const group = createWellington(new MeshStandardMaterial())
  const [shell, glass] = group.children
  assert.ok(shell instanceof Mesh && glass instanceof Mesh)
  assert.equal(glass.material.transparent, true)
  const surfaces = shell.geometry.getAttribute('tile')
  const generic = new Set<number>([
    Surface.glass,
    Surface.steel,
    Surface.warehouse,
    Surface.heritage,
    Surface.cafe,
    Surface.books,
    Surface.lobby,
    Surface.bar,
  ])
  for (let i = 0; i < surfaces.count; i++) assert.ok(!generic.has(surfaces.getZ(i)))
  const bounds = new Box3().setFromObject(group)
  assert.ok(Math.abs(bounds.max.y - 29.5) < 0.1)
  assert.ok((shell.geometry.index.count + glass.geometry.index.count) / 3 < 25000)
  for (const mesh of [glass, shell]) {
    for (const key of ['position', 'normal', 'tile', 'color'])
      assert.ok(mesh.geometry.getAttribute(key).array.every(Number.isFinite))
  }
})
