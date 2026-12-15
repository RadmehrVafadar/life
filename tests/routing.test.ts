import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { landmarks } from '../src/destinations.ts'
import { type City, inside, places, type Point } from '../src/geo.ts'
import { createRouter } from '../src/routing.ts'

test('pins partway along an edge use the section between them and retain both approaches', () => {
  const route = createRouter([['Front', 'minor', 12, [0, 0, 0, 0, 100, 0]]])
  assert.deepEqual(route([80, 4], [30, -6]), [
    [80, 4],
    [80, 0],
    [30, 0],
    [30, -6],
  ])
  assert.deepEqual(route([0, 0], [30, 0]), [
    [0, 0],
    [30, 0],
  ])
  assert.deepEqual(route([35, 10], [35, 10]), [[35, 10]])
  assert.equal(route([30, 0], [30, 100]), undefined)
  assert.equal(route([30, 0], [Number.NaN, 0]), undefined)
})

test('walks take the shorter connected path and keep its bends', () => {
  const route = createRouter([
    ['Front', 'major', 12, [0, 0, 60, 0, 100, 0]],
    ['Long way', 'local', 8, [100, 0, 100, 80]],
    ['Short way', 'path', 2, [60, 0, 80, 50, 100, 80]],
    ['Bay', 'minor', 9, [100, 80, 100, 120]],
  ])
  const path = [
    [15, 0],
    [60, 0],
    [80, 50],
    [100, 80],
    [100, 112],
  ]
  assert.deepEqual(route([15, 0], [100, 112]), path)
  assert.deepEqual(route([100, 112], [15, 0]), path.reverse())
})

test('grade-separated crossings and rail, highway or ramp links do not create junctions', () => {
  const route = createRouter([
    ['Upper', 'local', 6, [0, 0, 100, 0]],
    ['Lower', 'lane', 5, [50, -50, 50, 50]],
    ['C N R', 'rail', 4, [0, 0, 50, -50]],
    ['Gardiner', 'highway', 16, [0, 0, 50, 50]],
    ['Lake Shore Rees S Ramp', 'minor', 7, [100, 0, 50, 50]],
  ])
  assert.equal(route([0, 0], [50, 50]), undefined)
  assert.equal(createRouter([])([0, 0], [0, 1]), undefined)
})

test('water blocks both road segments and short approaches from a pin', () => {
  const water = [[42, -10, 43, -10, 43, 10, 42, 10]]
  const route = createRouter(
    [
      ['Crossing', 'path', 2, [0, 0, 100, 0]],
      ['Shore', 'local', 8, [0, 0, 0, 20, 100, 20, 100, 0]],
    ],
    water,
  )
  assert.deepEqual(route([0, 0], [100, 0]), [
    [0, 0],
    [0, 20],
    [100, 20],
    [100, 0],
  ])
  assert.equal(route([0, 0], [42.5, 0]), undefined)
  const coast = createRouter([['Waterfront', 'path', 2, [40, -20, 40, 20]]], water)
  assert.equal(coast([40, 4], [45, 4]), undefined)
})

test('every pair of Toronto stops and landmarks connects on land, including the waterfront', () => {
  const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
  const route = createRouter(city.roads, city.water)
  assert.equal(route([0, 0], [0, 1620]), undefined)
  const destinations = [...places, ...landmarks]
  for (const [i, a] of destinations.entries()) {
    for (const b of destinations.slice(i + 1)) {
      const from: Point = [a.x, a.z],
        to: Point = [b.x, b.z]
      const path = route(from, to)
      const label = `${a.label} to ${b.label}`
      assert.ok(path, label)
      assert.deepEqual(path[0], from)
      assert.deepEqual(path.at(-1), to)
      let length = 0
      for (let j = 1; j < path.length; j++) {
        const [x, z] = path[j - 1],
          [u, v] = path[j]
        const d = Math.hypot(u - x, v - z)
        assert.ok(d > 0, label)
        length += d
        for (let t = 0; t < 1; t += 5 / d)
          assert.ok(!city.water.some((r) => inside(r, x + (u - x) * t, z + (v - z) * t)), label)
      }
      assert.ok(length < 2 * Math.hypot(b.x - a.x, b.z - a.z), `${label} is ${length} m`)
    }
  }
})
