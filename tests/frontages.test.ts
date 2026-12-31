import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { streetUses, shopFronts, type Business } from '../src/shops.ts'
import type { City } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
const city: City = JSON.parse(readFileSync('public/data/city.json', 'utf8'))
const shops: Business[] = JSON.parse(readFileSync('public/data/shops.json', 'utf8'))
test('Commercial display windows require an assigned tenant and never repeat across an empty wall', () => {
  const signs = shopFronts(city, shops)
  const uses = streetUses(signs)
  let count = 0
  const types = new Set<number>()
  for (const [, r] of city.buildings) {
    const rows = uses.get(r)
    if (!rows) continue
    for (const [i, bays] of rows) {
      const j = (i + 2) % r.length
      const width = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1])
      let end = 0
      for (const bay of bays) {
        assert.ok(bay.start >= end - 1e-6 && bay.end <= width + 0.0001 && bay.end > bay.start)
        assert.ok(bay.end - bay.start <= 12.00001)
        assert.notEqual(bay.tile, Surface.books)
        assert.ok(bay.name.trim().length)
        types.add(bay.tile)
        count++
        end = bay.end
      }
    }
  }
  assert.equal(count, signs.length)
  assert.ok(count > 1900)
  assert.ok(types.size >= 6)
  assert.equal(streetUses([]).size, 0)
})
test('One business takes one bay of a long facade even if its footprint also borders other streets', () => {
  const ring = [200, 200, 270, 200, 270, 230, 200, 230]
  const sites = shopFronts({ ...city, buildings: [[18, ring]] }, [
    [208, 200, 'North Coffee', 'cafe'],
    [251, 200, 'West Market', 'market'],
  ])
  const rows = streetUses(sites).get(ring)
  assert.equal(rows?.size, 1)
  const front = rows?.get(0)
  assert.equal(front?.length, 2)
  assert.ok(front && front[0].end + 15 < front[1].start)
})
test('Entrances in separate cells compete for the same wall across a cell boundary', () => {
  const ring = [200, 192, 270, 192, 270, 230, 200, 230]
  const signs = shopFronts({ ...city, buildings: [[18, ring]] }, [
    [223, 185.1, 'First', 'cafe'],
    [225, 185.1, 'Too close', 'cafe'],
    [251, 192, 'Second', 'market'],
    [210, 185, 'Out of reach', 'market'],
  ])
  assert.deepEqual(signs.map((sign) => sign.name).sort(), ['First', 'Second'])
  assert.equal(signs[0].edge, signs[1].edge)
  assert.equal(signs[0].edge.ring, ring)
  assert.equal(signs[0].edge.edge, 0)
})
