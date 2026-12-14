import assert from 'node:assert/strict'
import test from 'node:test'
import { fixtures } from '../src/fixtures.ts'
import type { Paving } from '../src/geo.ts'

test('The Front crossing at Mofer has two aligned pedestrian faces on opposite masts, separate from through traffic', () => {
  const p: Paving = {
    poles: [
      [-28.6, 33.9, 'both'],
      [-25.8, 45.2, 'both'],
    ],
    roads: [],
    sidewalks: [],
    streetcar: [],
  }
  const build = fixtures(p, [], -29.5, 36.95, 45)
  let next = build.next()
  while (!next.done) next = build.next()
  const b = next.value
  const panels = (id: number) => b.tiles.flatMap((v, i) => (i % 3 === 2 && v === id ? [(i - 2) / 3] : []))
  for (const id of [34, 35]) {
    const indices = panels(id)
    assert.equal(indices.length, 8)
    assert.ok(b.normals[indices[0] * 3 + 2] * b.normals[indices[4] * 3 + 2] < -0.56)
    assert.ok(indices.every((i) => b.coords[i * 3 + 1] > 2.53))
  }
  assert.equal(panels(31).length + panels(36).length, 0)
})
