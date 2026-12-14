import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh, MeshBasicMaterial } from 'three'
import { bremnerLamps } from '../src/bremner.ts'
import { fixtures, globeHeight } from '../src/fixtures.ts'
import { createForecourt, forecourtObstacles } from '../src/forecourt.ts'
import { inside, type Paving, places } from '../src/geo.ts'
import { trafficPoses } from '../src/traffic.ts'

const paving: Paving = JSON.parse(
  readFileSync(new URL('../public/data/paving.json', import.meta.url), 'utf8'),
)
const on = (polygons: number[][][], x: number, z: number) =>
  polygons.some(([r, ...holes]) => inside(r, x, z) && !holes.some((h) => inside(h, x, z)))
test('CN Tower arrivals land on a surveyed sidewalk facing the tower', () => {
  const { x, z, yaw } = places[3]
  assert.ok(on(paving.sidewalks, x, z), 'missing sidewalk underfoot')
  assert.ok(!on(paving.roads, x, z))
  const bearing = 360 + (Math.atan2(-1114.35 - x, z - 696.3) * 180) / Math.PI
  assert.ok(Math.abs(bearing - yaw) < 1)
  assert.ok(forecourtObstacles.every((r) => !inside(r, x, z, 0.45)))
})

test('Bremner globes each contribute one light at the centre of the glass', () => {
  const lamps: number[] = []
  const { x, z } = places[3]
  Array.from(fixtures(paving, [], x, z, 115, true, lamps))
  for (const [u, v] of bremnerLamps) {
    const indices = lamps.flatMap((value, i) =>
      i % 3 === 0 && value === u && lamps[i + 2] === v ? [lamps[i + 1]] : [],
    )
    assert.deepEqual(indices, [globeHeight])
  }
})

test('School bus stays within the asphalt and moving cars clear it throughout the light cycle', () => {
  const [trailer, bus] = forecourtObstacles
  assert.ok(inside(trailer, -1009.4, 739))
  assert.ok(!inside(trailer, -1008.69, 741.3, 0.4))
  for (let i = 0; i < bus.length; i += 2) assert.ok(on(paving.roads, bus[i], bus[i + 1]))
  let count = 0
  for (let i = 0; i < 440; i++)
    for (const { x, z, scale, angle } of trafficPoses(i / 10, -1007, 752, 19)) {
      for (const end of [-2, 0, 2]) {
        assert.ok(
          !inside(bus, x + end * scale * Math.cos(angle), z + end * scale * Math.sin(angle), scale * 1.08),
        )
      }
      count++
    }
  assert.ok(count > 20)
})

test('Concession, bus and parking share two batches with finite vertices and packed artwork', () => {
  const group = createForecourt(new MeshBasicMaterial())
  assert.equal(group.children.length, 2)
  let total = 0
  for (const mesh of group.children) {
    assert.ok(mesh instanceof Mesh)
    const g = mesh.geometry
    assert.ok(g.attributes.position.array.every(Number.isFinite))
    if (g.attributes.uv) {
      assert.equal(g.attributes.uv.count, g.attributes.position.count)
      assert.ok(g.attributes.uv.array.every((x: number) => x >= 0 && x <= 1))
    }
    total += g.index.count / 3
  }
  assert.ok(total > 0 && total < 11000)
})
