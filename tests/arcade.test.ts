import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { type City, inside, type Paving, Walkable } from '../src/geo.ts'
import { arcade } from '../src/arcade.ts'

const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
const paving: Paving = JSON.parse(
  readFileSync(new URL('../public/data/paving.json', import.meta.url), 'utf8'),
)

test('Both upper storeys of 1 Church clear the surveyed pavement under the arcade', () => {
  const walk = new Walkable(city.bounds)
  let count = 0
  for (const [h, ring] of city.buildings) {
    const cut = arcade(h, ring)
    if (cut) count++
    walk.add(cut?.footprint ?? ring)
  }
  assert.equal(count, 2)
  for (let i = 0; i <= 4; i++) {
    const x = 17 + i * 1.8,
      z = 173.15 - i * 1.18
    assert.ok(paving.sidewalks.some(([r]) => inside(r, x, z)))
    assert.ok(!walk.blocked(x, z), `sidewalk blocked at ${[x, z]}`)
    assert.ok(walk.blocked(x + 1.8, z + 2.9), 'the inner wall must remain solid')
  }
})
