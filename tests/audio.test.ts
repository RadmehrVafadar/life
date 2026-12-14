import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshBasicMaterial } from 'three'
import type { Pose } from '../src/controls.ts'
import { fixtures } from '../src/fixtures.ts'
import type { Paving } from '../src/geo.ts'
import { crossingCue, signalHeads, soundscape, spatial, trafficSound } from '../src/sound.ts'
import { trafficPoses } from '../src/traffic.ts'

const viewer: Pose = {
  x: 0,
  z: 0,
  height: 1.67,
  yaw: 0,
  walked: 0,
  stride: 0,
  flying: false,
  immersive: false,
}

test('No audio or fixture work before the first gesture', () => {
  const sound = soundscape(() => assert.fail('read signals while muted'))
  sound.step({ ...viewer, walked: 1, stride: 1 }, 3)
})

test('A source pans with head yaw, softens behind the listener and fades in flight', () => {
  const east = spatial(viewer, 5, 1, 0)
  assert.ok(east.pan > 0.8)
  assert.ok(spatial({ ...viewer, yaw: Math.PI }, 5, 1, 0).pan < -0.8)
  assert.ok(Math.abs(spatial({ ...viewer, yaw: -Math.PI / 2 }, 5, 1, 0).pan) < 0.0001)
  assert.ok(spatial(viewer, 0, 1, -5).gain > spatial(viewer, 0, 1, 5).gain)
  assert.equal(spatial({ ...viewer, height: 80 }, 5, 1, 0).gain, 0)
  const overhead = spatial(viewer, 0, viewer.height, 0)
  assert.equal(overhead.pan, 0)
  assert.ok(Number.isFinite(overhead.gain) && overhead.gain <= 1)
})

test('A Front Street car shifts pitch on approach and departure, and has no tyre wash at rest', () => {
  const car = trafficPoses(0, -29.42, 37.84, 80).find((c) => c.speed > 2)
  assert.ok(car)
  const along = (d: number) => ({
    ...viewer,
    x: car.x + d * Math.cos(car.angle),
    z: car.z + d * Math.sin(car.angle),
  })
  const approaching = trafficSound(along(12), car)
  const receding = trafficSound(along(-12), car)
  assert.ok(approaching.pitch > receding.pitch && approaching.tyres > 0)
  const matchingVelocity = {
    x: car.speed * Math.cos(car.angle),
    y: 0,
    z: car.speed * Math.sin(car.angle),
  }
  const ridingAlong = trafficSound(along(12), car, matchingVelocity)
  assert.ok(approaching.pitch > ridingAlong.pitch && ridingAlong.pitch > receding.pitch)
  const stopped = trafficSound(along(12), { ...car, speed: 0, braking: true })
  assert.equal(stopped.tyres, 0)
  assert.ok(stopped.engine < approaching.engine && stopped.pitch < approaching.pitch)
  assert.equal(trafficSound({ ...along(12), height: 160 }, car).engine, 0)
})

test('Audible crossings follow the displayed walk intervals of the actual LED panels', () => {
  const paving: Paving = {
    roads: [],
    sidewalks: [],
    streetcar: [],
    poles: [
      [-28.6, 33.9, 'both'],
      [-25.8, 45.2, 'both'],
      [-58.1, 40.4, 'signal'],
    ],
  }
  const build = fixtures(paving, [], -42, 38, 48)
  let next = build.next()
  while (!next.done) next = build.next()
  const mesh = next.value.mesh(new MeshBasicMaterial())
  const signals = signalHeads(mesh.geometry)
  assert.equal(signals.length, 3)
  assert.equal(signals.filter((s) => s.east).length, 1)
  const north = { ...viewer, x: -29, z: 37 }
  const east = { ...viewer, x: -58, z: 40 }
  assert.equal(crossingCue(signals, north, 39.03)?.east, false)
  assert.equal(crossingCue(signals, north, 39.25), undefined, 'no extra pulse between calls')
  assert.notEqual(crossingCue(signals, north, 39.03)?.key, crossingCue(signals, north, 40.59)?.key)
  assert.equal(crossingCue(signals, east, 17.03)?.east, true)
  assert.equal(crossingCue(signals, east, 39.03), undefined)
  assert.equal(crossingCue(signals, north, 51), undefined, 'timer replaces the walk display')
  assert.equal(crossingCue(signals, { ...north, height: 50 }, 39.03), undefined)
  assert.equal(crossingCue([], north, 39.03), undefined)
})
