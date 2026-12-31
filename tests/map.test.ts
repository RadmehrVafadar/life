import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { type City, nearestStreet, places, type Point, type Road, streetLookup } from '../src/geo.ts'
import { directory, sights } from '../src/mapSearch.ts'
import { MapView } from '../src/mapView.ts'
import { shopFronts } from '../src/shops.ts'

const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))

test('street and landmark searches preserve Toronto names, group blocks and tolerate punctuation', () => {
  const find = directory(city.roads, [])
  const matches = (query: string) => find(query, places[0].x, places[0].z)
  for (const place of sights) assert.ok(matches(place.label).includes(place), place.label)
  assert.equal(matches('King and Bay')[0], places[1])
  assert.equal(matches('St Lawrence Market')[0], places[5])
  assert.equal(matches('ripleys')[0]?.label, "Ripley's Aquarium")
  assert.equal(matches('sankofa square')[0]?.label, 'Yonge & Dundas')
  assert.equal(matches('Front Street East')[0]?.label, 'Front St E')
  assert.equal(matches('front st e').filter((p) => p.label === 'Front St E').length, 1)
  assert.deepEqual(matches('Gardiner Xy'), [])
  assert.deepEqual(matches('!'), [])
  const near = matches('Yonge Street')[0]
  const north = find('Yonge St', -760, -1700)[0]
  assert.equal(near.label, 'Yonge St')
  assert.ok(north.z < near.z - 1200)
})

test('street labels preserve survey order at ties and look beyond sparse cells', () => {
  const roads: Road[] = [
    ['Footpath', 'path', 2, [0, -10, 0, 10]],
    ['Service lane', 'lane', 5, [0, -10, 0, 10]],
    ['Station', 'rail', 4, [0, -10, 0, 10]],
    ['', 'major', 12, [0, -10, 0, 10]],
    ['West', 'minor', 9, [-2, -200, -2, 220]],
    ['East', 'local', 8, [2, -10, 2, 10]],
    ['Overpass', 'highway', 16, [201, 0, 201, 10]],
  ]
  const streetAt = streetLookup(roads)
  assert.equal(streetAt(0, 0), 'West')
  assert.equal(streetAt(1, 0), 'East')
  assert.equal(streetAt(200, 0), 'Overpass')
  assert.equal(streetAt(-2, -129), 'West')
  assert.equal(streetAt(1000, 0), 'Overpass')
  assert.equal(streetLookup([])(0, 0), 'Downtown Toronto')
  // A populated bin can still contain only distant roads. The next bin may be closer.
  const sparse = streetLookup([
    ['Far', 'local', 8, [-63, 0, -63, 50]],
    ['Closer', 'local', 8, [128, 0, 128, 50]],
  ])
  assert.equal(sparse(63, 0), 'Closer')
  for (const x of [-130, -65, -64, -1, 0, 1, 64, 65, 127, 128, 200]) {
    for (const z of [-210, -65, 0, 64, 129, 222]) {
      assert.equal(streetAt(x, z), nearestStreet(roads, x, z), `label at ${x}, ${z}`)
    }
  }
})

test('a shop search ranks nearby branches first and looks back at the rendered sign', () => {
  const signs = shopFronts(
    city,
    JSON.parse(readFileSync(new URL('../public/data/shops.json', import.meta.url), 'utf8')),
  )
  const find = directory(city.roads, signs)
  const { x, z } = places[0]
  const branches = find('Tim Hortons', x, z).filter((p) => p.label === 'Tim Hortons')
  assert.ok(branches.length >= 3)
  assert.equal(branches[0].area, 'Church St')
  assert.ok(new Set(branches.map((p) => p.area)).size > 1)
  let last = 0
  for (const branch of branches) {
    assert.equal(branch.area, nearestStreet(city.roads, branch.x, branch.z))
    const distance = Math.hypot(branch.x - x, branch.z - z)
    assert.ok(distance >= last)
    last = distance
    const a = (branch.yaw * Math.PI) / 180
    assert.ok(
      signs.some(
        (s) =>
          s.name === branch.label &&
          Math.hypot(s.px - branch.x - 5 * Math.sin(a), s.pz - branch.z + 5 * Math.cos(a)) < 1e-5,
      ),
    )
  }
})

test('fit keeps the entire survey visible, panning and zooming retain the point between the fingers', () => {
  const view = new MapView(city.bounds)
  view.width = 366
  view.height = 348
  view.fit()
  for (const corner of [city.bounds.slice(0, 2), city.bounds.slice(2)]) {
    const [x, y] = view.screen(corner[0], corner[1])
    assert.ok(x >= 9 && x <= view.width - 9 && y >= 9 && y <= view.height - 9)
  }
  const point: Point = [places[0].x, places[0].z]
  const [a, b] = view.screen(...point)
  view.transform(2, a + 12, b - 8, 12, -8)
  const [u, v] = view.screen(...point)
  assert.ok(Math.hypot(u - a - 12, v - b + 8) < 1e-8)
  const [x, z] = view.world(u, v)
  assert.ok(Math.hypot(x - point[0], z - point[1]) < 1e-8)
  view.transform(1e8)
  assert.ok(view.scale <= 5)
  view.transform(1, 20, 30, 1e6, -1e6)
  assert.deepEqual([view.x, view.z], [city.bounds[0], city.bounds[3]])
})
