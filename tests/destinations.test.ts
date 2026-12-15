import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { aquariumFootprints } from '../src/aquarium.ts'
import { berczyObstacles } from '../src/berczy.ts'
import { bremnerFootprints } from '../src/bremner.ts'
import { landmarks } from '../src/destinations.ts'
import { esplanadeObstacles } from '../src/esplanade.ts'
import { financialFootprints } from '../src/financial.ts'
import { forecourtObstacles } from '../src/forecourt.ts'
import { type Inventory, streetIndex } from '../src/furniture.ts'
import { type City, distanceToSegment, inside, type Paving, Walkable } from '../src/geo.ts'
import { harbourFootprints } from '../src/harbour.ts'
import { eyeHeight, movement, radians } from '../src/movement.ts'
import { skylineFootprints } from '../src/skyline.ts'

test('landmark approaches start off the road with room for a step toward the view', () => {
  const load = (name: string) =>
    JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
  const city: City = load('city')
  const paving: Paving = load('paving')
  const streets: Inventory = load('streets')
  const walk = new Walkable(city.bounds)
  streetIndex(streets, load('speeds'), walk)
  for (const [, ring] of city.buildings) walk.add(ring)
  for (const ring of [
    ...city.water,
    ...aquariumFootprints,
    ...berczyObstacles,
    ...bremnerFootprints,
    ...esplanadeObstacles,
    ...financialFootprints,
    ...forecourtObstacles,
    ...harbourFootprints,
    ...skylineFootprints,
  ])
    walk.add(ring)
  for (const { label, x, z, yaw } of landmarks) {
    assert.ok(!walk.blocked(x, z), label)
    const [dx, dz] = movement(0, 1, -yaw * radians, 1)
    const [a, b] = walk.move(x, z, dx, dz)
    assert.ok(Math.hypot(a - x - dx, b - z - dz) < 1e-6, label)
    for (const [road, ...holes] of paving.roads)
      assert.ok(!inside(road, x, z) || holes.some((h) => inside(h, x, z)), label)
    for (const [a, b, c, d, half] of streets.cycling)
      assert.ok(distanceToSegment(x, z, a, b, c, d) > half, label)
  }
})

test('the landmark or street ahead fits the arrival frame on desktop and phone', () => {
  // World-space focal points, including the stadium lettering, tower crowns and bridge spans.
  const targets: Record<string, [number, number, number]> = {
    'Berczy Park': [-156.46, 1.7, 95.55],
    'The Esplanade': [52, 2, 145],
    'Eaton Centre Bridge': [-548.65, 10, -383.3],
    'Brookfield Place': [-442.2, 225.6, 261.1],
    'First Canadian Place': [-680.9, 287.4, 9.3],
    "Ripley's Aquarium": [-1075.6, 7, 745.3],
    'Rogers Centre': [-1251, 35, 909],
    'Amsterdam Bridge': [-890.7, 4, 1178],
    'Distillery District': [1115.5, 2, -123.8],
    'Kensington Market': [-2279.1, 2, -639.1],
    'Yonge & Dundas': [-619.1, 2, -831],
  }
  assert.deepEqual(landmarks.map((p) => p.label).sort(), Object.keys(targets).sort())
  for (const [fov, aspect] of [
    [64, 1.6],
    [88, 390 / 844],
  ]) {
    const camera = new PerspectiveCamera(fov, aspect, 0.09, 5300)
    for (const { label, x, z, yaw, pitch } of landmarks) {
      camera.position.set(x, eyeHeight, z)
      camera.rotation.set(pitch * radians, -yaw * radians, 0, 'YXZ')
      camera.updateMatrixWorld()
      const p = new Vector3(...targets[label]).project(camera)
      assert.ok(Math.abs(p.x) < 0.9 && Math.abs(p.y) < 0.9 && Math.abs(p.z) < 1, label)
    }
  }
})
