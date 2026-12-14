import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { roadLights } from '../src/headlamps.ts'
import { trafficPoses } from '../src/traffic.ts'

test('Night light pools track both bumpers, brake state, travel direction and draw limits', () => {
  const lamps = { value: 0 }
  const { mesh, update } = roadLights(lamps, { value: new T.Texture() })
  const first = trafficPoses(2, -29, 37)[0]
  const car = { ...first, x: 0, z: 0, angle: 0, scale: 1, braking: false }
  const g = mesh.geometry
  const { position, beam } = g.attributes
  update([car], 10, 0, 1.67)
  assert.equal(mesh.visible, false)
  lamps.value = 1
  update([car], 10, 0, 1.67)
  assert.equal(mesh.visible, true)
  assert.equal(g.drawRange.count, 12)
  assert.ok(position.getX(0) > 2.2 && position.getX(1) > 18)
  assert.ok(position.getX(4) < -2.2 && position.getX(5) < -6)
  assert.ok(beam.getZ(0) > 0 && beam.getZ(4) < 0)
  const tail = beam.getZ(4)
  car.braking = true
  car.angle = Math.PI * 0.5
  update([car], 10, 0, 1.67)
  assert.ok(beam.getZ(4) < tail * 3)
  assert.ok(position.getZ(0) > 2.2 && position.getZ(5) < -6)
  for (let k = 0; k < 8; k += 4) {
    const p = (i: number) => new T.Vector3().fromBufferAttribute(position, k + i)
    const normal = new T.Triangle(p(0), p(1), p(2)).getNormal(new T.Vector3())
    assert.ok(normal.y > 0.999)
    assert.ok(p(0).y < -0.05 && p(0).y > -0.092)
  }
  update(Array(12).fill(car), 10, 0, 1.67)
  assert.equal(g.drawRange.count, 8 * 12)
  assert.equal(mesh.material.depthWrite, false)
  assert.equal(mesh.material.blending, T.AdditiveBlending)
  update([car], 10, 0, 62)
  assert.equal(mesh.visible, false)
  update([car], 0, 90, 1.67)
  assert.equal(mesh.visible, false)
})
