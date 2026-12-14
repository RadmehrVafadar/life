import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, Texture } from 'three'
import { type City, type Paving, inside, places } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
import { createPavement } from '../src/pavement.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = load('city'),
  paving: Paving = load('paving')

test('street wear is streamed in two draws with ironwork in the carriageway', () => {
  const atlas = readFileSync(new URL('../public/textures/pavement.webp', import.meta.url))
  assert.equal(atlas.toString('ascii', 8, 12), 'WEBP')
  const { group, update } = createPavement(city, paving, new MeshBasicMaterial(), new Texture())
  for (const { label, x, z } of places) {
    update(x, z, 1.7, false)
    assert.ok(group.children.length <= 2)
    const decals = group.getObjectByName('Pavement wear and ironwork')
    assert.ok(decals instanceof Mesh)
    const positions = decals.geometry.getAttribute('position'),
      uv = decals.geometry.getAttribute('uv')
    assert.ok(positions.array.every(Number.isFinite))
    const types = new Set<number>()
    for (let i = 0; i < positions.count; i += 4) {
      const tile = Math.floor(uv.getX(i) * 4) + 4 * Math.floor(uv.getY(i) * 4)
      types.add(tile)
      const y = positions.getY(i)
      assert.ok((y > -0.11 && y < -0.103) || (y > 0.003 && y < 0.009))
      if (tile !== 8 && tile !== 9) continue
      const u = (positions.getX(i) + positions.getX(i + 2)) / 2
      const v = (positions.getZ(i) + positions.getZ(i + 2)) / 2
      assert.ok(
        paving.roads.some(([r, ...holes]) => inside(r, u, v) && !holes.some((h) => inside(h, u, v))),
        label,
      )
      assert.ok(!(u > -67 && u < -24 && v > 20 && v < 53), 'no conflicts with custom Church St corner')
    }
    if (label === 'Gooderham Building') assert.equal(types.size, 16)
    let releases = 0
    decals.geometry.addEventListener('dispose', () => releases++)
    update(x + 2, z, 1.7, false)
    assert.equal(releases, 0)
    update(x, z, 1.7, true)
    assert.equal(releases, 1)
    update(x, z, 110, true)
    assert.ok(!group.visible)
  }
})

test('Church track allowance sits above asphalt and below paint, at survey rail centres only', () => {
  const { group, update } = createPavement(city, paving, new MeshBasicMaterial(), new Texture())
  update(-30.2, 35.45, 1.7, false)
  const track = group.getObjectByName('TTC concrete track allowance')
  assert.ok(track instanceof Mesh)
  const pos = track.geometry.getAttribute('position'),
    kind = track.geometry.getAttribute('tile')
  const bed: number[][] = []
  for (let i = 0; i < pos.count; i += 4) {
    assert.ok(pos.getY(i) > -0.12 && pos.getY(i) < -0.103)
    if (kind.getZ(i) === Surface.trackBed) {
      const ring = []
      for (let k = 0; k < 4; k++) ring.push(pos.getX(i + k), pos.getZ(i + k))
      bed.push(ring)
    }
  }
  assert.ok(bed.some((r) => inside(r, -58, 28)))
  assert.ok(
    bed.some((r) => inside(r, -54.4746, 23.1259)),
    'no asphalt wedge between two concrete sections of the curved Church track',
  )
  assert.ok(!bed.some((r) => inside(r, -44, 38)))
})
