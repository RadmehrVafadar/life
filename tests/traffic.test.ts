import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh, MeshBasicMaterial } from 'three'
import { type City, distanceToSegment, extent, inside, type Paving, places, Walkable } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
import { trafficPoses, authoredRoutes, routes } from '../src/traffic.ts'
import { createTransit, cycleReservations } from '../src/transit.ts'

const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
const paving: Paving = JSON.parse(
  readFileSync(new URL('../public/data/paving.json', import.meta.url), 'utf8'),
)

test('Every landing has traffic and the fitted lanes clear rail and cycling reservations', () => {
  for (const { x, z, label } of places) {
    const observations = Array.from({ length: 44 }, (_, t) => trafficPoses(t, x, z))
    assert.ok(
      observations.every((cars) => cars.length > 0),
      label,
    )
    assert.ok(
      observations.some((cars) => cars.some((p) => p.speed > 3)),
      label,
    )
  }
  const streets = JSON.parse(readFileSync(new URL('../public/data/streets.json', import.meta.url), 'utf8'))
  const lines = [...paving.streetcar, ...cycleReservations(streets.cycling)].map((line) => ({
    line,
    ...extent(line),
  }))
  const surveyed = routes.slice(authoredRoutes.length)
  assert.ok(surveyed.length >= 100)
  assert.ok(surveyed.some((r) => r.length > 500 && r.stops.length >= 4))
  for (const path of surveyed) {
    const b = path.bounds
    const near = lines.filter(
      (l) => l.left < b.right + 3 && l.right > b.left - 3 && l.top < b.bottom + 3 && l.bottom > b.top - 3,
    )
    for (let i = 0; i < path.length; i += 1.1) {
      const [x, z] = path.sample(i)
      for (const { line } of near)
        for (let j = 2; j < line.length; j += 2)
          assert.ok(distanceToSegment(x, z, line[j - 2], line[j - 1], line[j], line[j + 1]) > 2.25)
    }
  }
})

test('Cars queue on red, clear the three protected crossings, and accelerate without jumping between cycles', () => {
  const crossings = [
    [-61.8, 49.5, -54.1, 61.9],
    [-41, 66.9, -32.6, 63.9],
    [-29.6, 34.3, -23.9, 42.8],
  ] as const
  const near = (t: number) => trafficPoses(t, -30.2, 35.45, 92)
  assert.ok(
    near(0).some((p) => p.speed > 6 && p.style === 0),
    'A Beck cab arrives from Church at launch',
  )
  assert.ok(
    near(6).some((p) => p.speed === 0 && p.braking && p.x < -62 && p.z > 60),
    'Front queue',
  )
  assert.ok(
    near(26).some((p) => p.speed === 0 && p.braking && p.z > 65),
    'Church queue',
  )
  let prev = near(0)
  for (let step = 1; step <= 440; step++) {
    const t = step / 10,
      phase = (t + 5) % 44
    const cars = near(t)
    for (const p of cars) {
      const old = prev.find((c) => c.id === p.id)
      if (old) {
        assert.equal(old.style, p.style)
        assert.ok(Math.hypot(old.x - p.x, old.z - p.z) < 1.14)
        assert.ok(Math.abs(old.speed - p.speed) < 0.33)
      }
      for (const [i, [a, b, c, d]] of crossings.entries()) {
        if (i === 1 ? phase >= 22.4 && phase <= 41.8 : phase >= 0.4 && phase <= 19.8)
          assert.ok(distanceToSegment(p.x, p.z, a, b, c, d) > 2.5)
      }
      for (const q of cars) if (q.id !== p.id) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 3)
    }
    prev = cars
  }
})

test('Every moving axle stays on surveyed pavement and clear of parked cars', () => {
  class Parking extends Walkable {
    all: { x: number; z: number }[] = []
    override add(r: number[]) {
      this.all.push(extent(r))
    }
  }
  const parking = new Parking(city.bounds)
  createTransit(city, paving, new MeshBasicMaterial(), parking)
  const cells = new Map<number, number[][][]>()
  const key = (x: number, z: number) => Math.floor(x / 38) + 4096 * Math.floor(z / 38)
  const nearby = new Map<number, typeof parking.all>()
  for (const p of parking.all)
    for (const dx of [-6, 6])
      for (const dz of [-6, 6]) {
        const k = key(p.x + dx, p.z + dz)
        const slot = nearby.get(k) ?? []
        if (slot.at(-1) !== p) slot.push(p)
        nearby.set(k, slot)
      }
  for (const rings of paving.roads) {
    const { left, right, top, bottom } = extent(rings[0])
    for (let x = left; x <= right + 38; x += 38)
      for (let z = top; z <= bottom + 38; z += 38) {
        const i = key(x, z)
        const roads = cells.get(i) ?? []
        roads.push(rings)
        cells.set(i, roads)
      }
  }
  for (let i = 0; i < 176; i++) {
    for (const { x, z, angle, scale } of trafficPoses(i * 0.25, 0, 0, 4100)) {
      const c = Math.cos(angle),
        s = Math.sin(angle)
      for (const u of [-1.42, 1.43])
        for (const v of [-0.94, 0.94]) {
          const a = x + u * c - v * s * scale,
            b = z + u * s + v * c * scale
          const hit = cells
            .get(key(a, b))
            ?.some(([r, ...holes]) => inside(r, a, b) && !holes.some((h) => inside(h, a, b)))
          assert.ok(hit, `wheel on curb at ${a},${b}`)
        }
      for (const p of nearby.get(key(x, z)) ?? []) {
        if (Math.abs(p.x - x) > 6 || Math.abs(p.z - z) > 6) continue
        const along = (p.x - x) * c + (p.z - z) * s,
          across = (p.x - x) * s - (p.z - z) * c
        assert.ok(
          Math.abs(along) > 4.6 || Math.abs(across) > 1.04 * (1 + scale),
          `car at ${x},${z} near ${p.x},${p.z}`,
        )
      }
    }
  }
})

test('The moving fleet uses a separate bounded draw budget, live lamps, rotating spokes and road-space shadows', () => {
  const { traffic, update } = createTransit(city, paving, new MeshBasicMaterial())
  update(0.9, -30.2, 35.45)
  const cab = traffic.getObjectByName('Beck taxi')
  assert.ok(cab instanceof Mesh)
  const { tile, position } = cab.geometry.attributes
  const first = position.array.slice()
  const signals = []
  for (let j = 0; j < tile.count; j++) if (tile.getZ(j) === Surface.signal) signals.push(position.getX(j))
  assert.ok(signals.some((x) => x > 1.9) && signals.some((x) => x < -1.9))
  update(1, -30.2, 35.45)
  assert.ok(position.array.some((n: number, i: number) => n !== first[i]))
  const shadow = Array.from({ length: tile.count }, (_, i) => i).filter(
    (i) => tile.getZ(i) === Surface.asphalt,
  )
  assert.equal(shadow.length, 20)
  cab.updateMatrix()
  for (const j of shadow) {
    const x = position.getX(j),
      z = position.getZ(j),
      m = cab.matrix.elements
    assert.ok(Math.abs(tile.getX(j) * 5.4 - (m[0] * x + m[8] * z + m[12])) < 0.001)
  }
  for (const { x, z } of places)
    for (let t = 0; t < 88; t += 2) {
      update(t, x, z)
      assert.ok(traffic.children.length <= 12)
      let tris = 0
      for (const mesh of traffic.children) {
        assert.ok(mesh instanceof Mesh)
        tris += mesh.geometry.index.count / 3
        assert.ok(Math.hypot(mesh.position.x - x, mesh.position.z - z) < 145.05)
      }
      assert.ok(tris <= 7000)
    }
  update(0, 1e4, 1e4)
  assert.equal(traffic.children.length, 0)
})
