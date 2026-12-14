import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh, MeshBasicMaterial } from 'three'
import {
  type City,
  type Paving,
  Walkable,
  distanceToSegment,
  extent,
  geo,
  inside,
  places,
} from '../src/geo.ts'
import { createTransit } from '../src/transit.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = load('city')
const paving: Paving = load('paving')

test('published survey covers Toronto landmarks and keeps pedestrian starts clear', () => {
  assert.deepEqual(geo(0, 0), [43.64885, -79.37325])
  assert.deepEqual(city.bounds, [-2700, -2600, 1800, 1800])
  assert.ok(city.buildings.length > 8500 && city.trees.length > 15000)
  assert.ok(
    city.parks.some((r) => inside(r, -147, 87)),
    'Berczy Park',
  )
  assert.ok(
    city.water.some((r) => inside(r, 0, 1620)),
    'Toronto Harbour',
  )
  assert.ok(
    city.buildings.some(([h, r]) => h > 20 && h < 31 && inside(r, -80, 50)),
    'Gooderham Building',
  )
  const tower = city.buildings.filter(([, r]) => inside(r, -680, 10))
  assert.ok(tower.some(([h]) => h > 260) && tower.some(([h]) => h < 30), 'podium and tower heights')
  const blocked = new Walkable(city.bounds)
  for (const ring of city.water) blocked.add(ring)
  for (const [height, ring] of city.buildings) {
    assert.ok(height > 0 && height < 600)
    blocked.add(ring)
  }
  for (const { x, z, label } of places) assert.equal(blocked.blocked(x, z), false, label)
})

test('packed polygons preserve shells, holes and contiguous named streets', () => {
  for (const polygon of [
    ...paving.roads,
    ...paving.sidewalks,
    ...city.buildings.map(([, ring]) => [ring]),
    ...city.parks.map((r) => [r]),
    ...city.water.map((r) => [r]),
  ]) {
    for (const [i, ring] of polygon.entries()) {
      assert.ok(ring.length >= 6 && ring.length % 2 === 0 && ring.every(Number.isFinite))
      assert.ok(i === 0 ? extent(ring).area < 0 : extent(ring).area > 0)
      assert.ok(ring[0] !== ring.at(-2) || ring[1] !== ring.at(-1))
    }
  }
  const junctions = new Set<string>()
  for (const [name, kind, width, r] of city.roads) {
    assert.ok(r.length >= 4 && r.length % 2 === 0 && r.every(Number.isFinite))
    assert.ok(name && width > 0 && width < 40)
    if (kind === 'minor' && r.some((x, i) => i % 2 === 0 && Math.hypot(x + 47.1, r[i + 1] - 27.5) < 0.25))
      junctions.add(name)
  }
  for (const name of ['Wellington St E', 'Church St', 'Front St E']) assert.ok(junctions.has(name))
  const sources = load('sources')
  assert.equal(sources.licence, 'https://open.toronto.ca/open-data-licence/')
  assert.equal(sources.sources.length, 12)
  for (const record of sources.sources) assert.match(record.sha256, /^[a-f0-9]{64}$/)
})

test('a degenerate face cannot erase a whole city block or duplicate a cross-tile structure', () => {
  // These 2026 massing solids contain repeated two-point rings in otherwise
  // usable meshes. Union Station also appears on two adjacent tiles.
  for (const [x, z] of [
    [40, 21],
    [85, 11],
    [-589, 407],
    [-264, 496],
  ]) {
    assert.ok(
      city.buildings.some(([, r]) => inside(r, x, z)),
      `missing footprint at ${x}, ${z}`,
    )
  }
  assert.equal(new Set(city.buildings.map((r) => JSON.stringify(r))).size, city.buildings.length)
})

test('storefronts face the street and avoid duplicate or institutional listings', () => {
  const shops: [number, number, string, string][] = load('shops')
  assert.ok(shops.length > 2000)
  const near = shops.filter(([x, z]) => x > -100 && x < 100 && z > -25 && z < 80)
  for (const name of ['Mofer Coffee', "C'est What?", 'Flatiron & Firkin', 'A&W', 'Au Pain Doré']) {
    assert.ok(
      near.some(([, , n]) => n === name),
      name,
    )
  }
  assert.ok(
    shops.some(([x, z, n]) => n === 'Tim Hortons' && Math.hypot(x + 35.6, z - 102.8) < 1),
    '55 Front E has its entrance on Church',
  )
  for (const [x, z, name] of near) {
    assert.ok(
      city.buildings.some(([, ring]) =>
        ring.some(
          (u, i) =>
            i % 2 === 0 &&
            distanceToSegment(
              x,
              z,
              u,
              ring[i + 1],
              ring[(i + 2) % ring.length],
              ring[(i + 3) % ring.length],
            ) < 0.08,
        ),
      ),
      name,
    )
  }
  const byName = new Map<string, number[][]>()
  for (const [x, z, name, kind] of shops) {
    assert.ok(Number.isFinite(x) && Number.isFinite(z) && kind)
    assert.doesNotMatch(name, /\d{6,}|#\d+$|\b(?:cafeteria|compass group|hospital|aramark|staff)\b/i)
    const others = byName.get(name) ?? []
    for (const [u, v] of others) assert.ok(Math.hypot(u - x, v - z) >= 24.999, name)
    others.push([x, z])
    byName.set(name, others)
  }
})

test('parked cars register solid footprints while five linked sections track the Wellington turn', () => {
  class Parking extends Walkable {
    spaces: number[][] = []
    override add(r: number[]) {
      this.spaces.push(r)
      super.add(r)
    }
  }
  const parking = new Parking(city.bounds)
  const { group, update } = createTransit(city, paving, new MeshBasicMaterial(), parking)
  assert.ok(parking.spaces.length > 1000)
  for (const { x, z, label } of places) assert.ok(!parking.blocked(x, z), label)
  const near = parking.spaces.filter((r) => Math.hypot(r[0] + 30, r[1] - 33) < 80)
  assert.ok(near.length >= 3)
  for (const r of near) {
    const { x, z } = extent(r)
    assert.ok(parking.blocked(x, z))
    assert.ok(paving.roads.some(([outer]) => r.every((v, k) => k % 2 || inside(outer, v, r[k + 1]))))
  }
  update(0, -30, 33)
  const lead = group.children[0],
    tail = group.children[4]
  assert.ok(lead.visible && tail.visible)
  assert.ok(lead instanceof Mesh)
  const position = lead.geometry.getAttribute('position'),
    color = lead.geometry.getAttribute('color')
  const wheelWell = Array.from({ length: position.count }, (_, i) => i).some(
    (i) =>
      Math.abs(Math.abs(position.getX(i)) - 0.93) < 0.27 &&
      position.getY(i) > 0.48 &&
      position.getY(i) < 0.72 &&
      Math.abs(position.getZ(i)) > 1.25 &&
      color.getX(i) < 0.02 &&
      color.getY(i) < 0.02 &&
      color.getZ(i) < 0.02,
  )
  assert.ok(wheelWell, 'the bogie face must be outside the painted side skirt')
  assert.ok(Math.hypot(lead.position.x + 54, lead.position.z - 14) < 2)
  const initial = lead.position.clone()
  update(4, -30, 33)
  assert.ok(Math.abs(lead.rotation.y - tail.rotation.y) > 0.5, 'articulation through the curve')
  update(10, -30, 33)
  assert.ok(lead.position.x < -90 && lead.position.z > 35)
  update(0, -30, 33)
  assert.ok(initial.distanceTo(lead.position) < 1e-6, 'timing independent of render cadence')
  let triangles = 0
  for (const mesh of group.children.filter((m) => m.visible)) {
    assert.ok(mesh instanceof Mesh)
    triangles += mesh.geometry.index.count / 3
    for (const attr of ['position', 'normal', 'tile', 'color'])
      assert.ok(mesh.geometry.getAttribute(attr).array.every(Number.isFinite))
  }
  assert.ok(triangles > 4000 && triangles < 20000)
  const parked = group.getObjectByName('Parked vehicles')
  assert.ok(parked instanceof Mesh)
  let disposed = 0
  parked.geometry.addEventListener('dispose', () => disposed++)
  update(0, -1700, -500)
  assert.equal(disposed, 1)
  assert.ok(!lead.visible)
  update(35, -175, 111)
  const peak = group.children.reduce(
    (sum, m) => sum + (m.visible && m instanceof Mesh ? m.geometry.index.count / 3 : 0),
    0,
  )
  assert.ok(peak <= 20000, `both passing streetcars and parked vehicles use ${peak} triangles`)
})
