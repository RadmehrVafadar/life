import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { DoubleSide, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { civicFootprints, createCivic } from '../src/civic.ts'
import { streetIndex } from '../src/furniture.ts'
import { bremnerFootprints } from '../src/bremner.ts'
import { forecourtObstacles } from '../src/forecourt.ts'
import { type City, extent, inside, type Paving, places, Walkable } from '../src/geo.ts'
import { createHarbour, harbourFootprints } from '../src/harbour.ts'
import { paths } from '../src/peoplePaths.ts'
import { isVisitorSurface } from '../src/visitors.ts'

const data = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = data('city'),
  paving: Paving = data('paving')
const obstacles = [
  ...streetIndex(data('streets'), data('speeds')).obstacles,
  ...harbourFootprints,
  ...civicFootprints,
  ...bremnerFootprints,
  ...forecourtObstacles,
]
const views = places.filter((p) =>
  ['Harbourfront', 'Nathan Phillips Square', 'Union Station'].includes(p.label),
)

test('sightseers, two-way promenades and vendor queues reach the launch views within the stereo cap', () => {
  const crowd = paths(city, paving, obstacles)
  for (const { label, x, z } of views) {
    const region = label === 'Harbourfront' ? 'Simcoe WaveDeck' : label
    const frame = (time: number) => crowd(time, x, z, 0.29, 50).filter((p) => p.party === region)
    const snapshot = () => frame(0).map(({ x, z, ground, phase, angle }) => [x, z, ground, phase, angle])
    const start = snapshot()
    for (const t of [0, 1.25, 5, 10.2, 42, 66, 117]) {
      const people = frame(t)
      assert.ok(people.length >= 6, `${label} needs visitors`)
      if (label === 'Harbourfront')
        assert.ok(
          crowd(t, x, z, 0.29, 50).filter((p) => p.party === 'Amsterdam Bridge' && p.motion === 1).length >=
            3,
          'moving silhouettes should be visible from the WaveDeck in stereo',
        )
      assert.ok(
        people.some((p) => p.activity === 'walk' && p.motion === 1),
        label,
      )
      assert.ok(
        people.some((p) => p.activity === (label === 'Union Station' ? 'queue' : 'look')),
        label,
      )
      assert.ok(people.every((p) => p.dist > 2.65 ** 2 && p.phase >= 0 && p.phase < 2 * Math.PI))
    }
    assert.deepEqual(snapshot(), start)
  }
})

test('promenades stay on the built walk surfaces, above the slip and outside the reflecting pool', () => {
  const mat = new MeshBasicMaterial({ side: DoubleSide })
  const civic = createCivic(mat),
    harbour = createHarbour(mat)
  civic.updateMatrixWorld(true)
  harbour.updateMatrixWorld(true)
  const decks = new Map([
    ['Nathan Phillips Square', civic.getObjectByName('Nathan Phillips Square')?.children[0]],
    ['Union Station', civic.getObjectByName('Union Station')?.children[0]],
    ['Simcoe WaveDeck', harbour.getObjectByName('Simcoe WaveDeck')],
    ['Amsterdam Bridge', harbour.getObjectByName('Marina Four')],
    ['Simcoe Slip', harbour.getObjectByName('Marina Four')],
  ])
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.25)
  const furniture = new Walkable(city.bounds)
  for (const ring of obstacles) furniture.add(ring)
  const crowd = paths(city, paving, obstacles)
  const seen = new Set<string>()
  // Include distant routes even when an approach sidewalk fills the headset's active pool.
  for (const { x, z } of views)
    for (let t = 0; t < 176; t += 1.375) {
      for (const p of crowd(t, x, z, 0.29, 512)) {
        if (!decks.has(p.party)) continue
        const mesh = decks.get(p.party)
        assert.ok(mesh, p.party)
        assert.ok(!furniture.blocked(p.x, p.z), `walk blocked at ${p.x},${p.z}`)
        if (seen.has(p.party) && t % 11 !== 0) continue
        seen.add(p.party)
        ray.ray.origin.set(p.x, p.ground + 0.18, p.z)
        const floor = ray.intersectObject(mesh)[0]
        assert.ok(
          floor && Math.abs(floor.point.y - p.ground) < 0.002,
          `${p.party} missing floor at ${p.x},${p.z} expected ${p.ground} got ${floor?.point.y}`,
        )
      }
    }
  assert.deepEqual(seen, new Set(decks.keys()))
})

test('Bremner groups clear the CN landing, pavement cutouts and car park throughout their walk', () => {
  const crowd = paths(city, paving, obstacles)
  const furniture = new Walkable(city.bounds)
  for (const ring of obstacles) furniture.add(ring)
  const sidewalks = paving.sidewalks.filter(([r]) => {
    const { left, right, top, bottom } = extent(r)
    return left < -884 && right > -1080 && top < 880 && bottom > 687
  })
  for (let frame = 0; frame < 400; frame++) {
    const people = crowd(frame * 0.37, -968, 755.2, 0.29, 50)
    const north = people.filter((p) => p.party === 'Aquarium')
    const south = people.filter((p) => p.party === 'Bremner')
    assert.ok(north.length >= 11 && south.length >= 8, 'both sides of Bremner need a crowd')
    assert.ok(north.filter((p) => p.activity === 'queue').length >= 5, 'line at the refreshments trailer')
    assert.equal(north.filter((p) => p.ground === -0.019).length, 2, 'queue reaches the trailer apron')
    assert.ok(
      north.filter((p) => p.activity === 'walk' && p.colors[9] > 0.74 && p.colors[10] < 0.16).length >= 4,
      'school group in fluorescent shirts',
    )
    assert.ok(south.some((p) => p.activity === 'look') && south.some((p) => p.motion === 1))
    for (const p of people) {
      if (!['Aquarium', 'Bremner', 'Roundhouse Park'].includes(p.party)) continue
      assert.ok(p.dist > 3.4 ** 2 && Math.hypot(p.x + 969, p.z - 757) > 3.4)
      assert.ok(p.phase >= 0 && p.phase < Math.PI * 2)
      assert.ok(!furniture.blocked(p.x, p.z))
      if (p.ground !== 0) {
        assert.equal(p.activity, 'queue')
        assert.ok(isVisitorSurface(p.x, p.z, p.ground))
        continue
      }
      assert.ok(
        sidewalks.some(([r, ...holes]) => inside(r, p.x, p.z) && !holes.some((h) => inside(h, p.x, p.z))),
        `off pavement ${p.party} ${p.x},${p.z}`,
      )
    }
  }
  assert.ok(crowd(0, -945, 837, 0.29, 50).filter((p) => p.party === 'Roundhouse Park').length >= 4)
})
