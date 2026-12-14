import assert from 'node:assert/strict'
import test from 'node:test'
import { omitCivic } from '../src/civic.ts'
import { places } from '../src/geo.ts'
import { Batch } from '../src/mesh.ts'
import { baseGround } from '../src/city.ts'

test('ground triangles stay small enough to preserve asphalt at grazing angles', () => {
  const b = new Batch()
  baseGround(b)
  for (let i = 0; i < b.triangles.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = b.triangles[i + j] * 3,
        c = b.triangles[i + ((j + 1) % 3)] * 3
      assert.ok(Math.hypot(b.coords[a] - b.coords[c], b.coords[a + 2] - b.coords[c + 2]) < 230)
      assert.ok(b.coords[a + 1] < -0.12)
    }
  }
})

test('the three Peace Arches do not extrude into solid walls across the reflecting pool', () => {
  for (const [x, z] of [
    [-802.15, -382.2],
    [-810.35, -379.55],
    [-794.15, -384.35],
  ]) {
    assert.equal(omitCivic(x, z, 5.1), true)
    assert.equal(omitCivic(x, z, 20), false)
  }
})
test('the complete CN Tower antenna fits in the desktop landing frame', () => {
  const stop = places.find((p) => p.label === 'CN Tower')
  assert.ok(stop)
  const elevation = (Math.atan2(553.3 - 1.67, Math.hypot(stop.x + 1114.35, stop.z - 696.3)) * 180) / Math.PI
  assert.ok(stop.pitch + 29 > elevation + 2)
})
