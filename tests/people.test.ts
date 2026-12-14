import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { constructionFootprints } from '../src/construction.ts'
import { streetIndex } from '../src/furniture.ts'
import { type City, extent, inside, type Paving, places, Walkable } from '../src/geo.ts'
import { medianFootprints } from '../src/median.ts'
import { createPeople } from '../src/people.ts'
import { bodyMesh, joints, looks } from '../src/peopleModel.ts'
import { type Person, paths } from '../src/peoplePaths.ts'
import { beaverObstacle } from '../src/refuge.ts'
import { retailObstacles } from '../src/retail.ts'
import { trafficPoses } from '../src/traffic.ts'
import { isVisitorSurface } from '../src/visitors.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = load('city'),
  paving: Paving = load('paving')

test('near portraits have a continuous profile and separate fingers within the Quest triangle budget', () => {
  let maxNear = 0,
    maxStreet = 0
  for (let i = 0; i < looks.length; i++) {
    const near = bodyMesh(i, true),
      street = bodyMesh(i, false)
    assert.ok(near.index && street.index)
    maxNear = Math.max(maxNear, near.index.count / 3)
    maxStreet = Math.max(maxStreet, street.index.count / 3)
    const rig = near.getAttribute('rig'),
      pos = near.getAttribute('position'),
      uv = near.getAttribute('uv')
    const tips = new Set<number>()
    let tip = 0,
      bridge = 0
    for (let j = 0; j < pos.count; j++) {
      if (rig.getX(j) === joints.leftHand && pos.getY(j) < -0.135) tips.add(pos.getY(j))
      if (uv.getY(j) >= 0.5) continue
      assert.equal(rig.getX(j), joints.head)
      assert.ok(uv.getX(j) < 0.25 && uv.getY(j) > 0.25, 'base portrait stays in its own tile')
      if (Math.abs(pos.getX(j)) < 0.001) {
        if (Math.abs(pos.getY(j) - 0.153) < 0.001) tip = Math.max(tip, pos.getZ(j))
        if (Math.abs(pos.getY(j) - 0.187) < 0.001) bridge = Math.max(bridge, pos.getZ(j))
      }
    }
    assert.equal(tips.size, 4, looks[i])
    assert.ok(tip > bridge + 0.012 && bridge > 0.11, looks[i])
  }
  // Also charge both footfalls and the sun shadow for every actor.
  assert.ok(4 * maxNear + 46 * maxStreet + 50 * 6 <= 20_000)
})

test('portrait assignment survives pose row changes while eyelids and speaking mouths animate', () => {
  const { group, update } = createPeople(city, paving)
  const portraits = new Map<number, number>()
  let blink = false,
    speech = false
  for (let i = 0; i < 80; i++) {
    const frame = update(i / 20, -30.2, 35.45, 1.68, i % 2 === 1)
    assert.ok(frame)
    for (const mesh of group.children) {
      assert.ok(mesh instanceof InstancedMesh)
      const attr = mesh.geometry.getAttribute('actor')
      if (!attr) continue
      for (let n = 0; n < mesh.count; n++) {
        const person: Person = frame.actors[attr.getX(n)]
        const portrait = attr.getY(n)
        assert.ok(Number.isInteger(portrait) && portrait >= 0 && portrait < 8)
        if (portraits.has(person.phase)) assert.equal(portrait, portraits.get(person.phase))
        portraits.set(person.phase, portrait)
        if (attr.getZ(n) > 0.5) blink = true
        if (attr.getW(n) > 0.3) {
          assert.equal(person.activity, 'talk')
          speech = true
        }
      }
    }
  }
  assert.ok(blink && speech)
  assert.ok(new Set(portraits.values()).size >= 6)
})

test('shop lines and sidewalk routes clear bus shelters, litter bins and bicycle rings', () => {
  const furniture = new Walkable(city.bounds)
  const { obstacles } = streetIndex(load('streets'), load('speeds'))
  const rings = [
    ...obstacles,
    ...retailObstacles,
    beaverObstacle,
    ...constructionFootprints,
    ...medianFootprints,
  ]
  for (const r of rings) furniture.add(r)
  assert.ok(rings.length > 10000)
  const nearby = paths(city, paving, rings)
  for (const { x, z, label } of places) {
    for (let i = 0; i < 176 * 5; i += label === 'Gooderham Building' ? 1 : 17) {
      const actors = nearby(i / 5, x, z, 0.29, 50)
      assert.ok(actors.length >= (label === 'CN Tower' ? 9 : 20), label)
      for (const p of actors)
        assert.ok(!furniture.blocked(p.x, p.z), `Obstacle in ${p.party || label} route at ${p.x},${p.z}`)
    }
  }
})
const refuge = [
  -39.1, 32.7, -38.8, 31.3, -38.1, 30, -35.8, 28.4, -29.9, 26.6, -19.8, 24.6, -22.1, 29.7, -28.5, 34.8,
  -34.7, 37.9, -36.6, 37.7, -38, 36.5,
]

test('walkers use sidewalks, public decks, plazas, crossings or the island and give the viewer room', () => {
  const { group, update } = createPeople(city, paving, new Vector3(-0.81, 0.29, 0.59))
  const blocked = new Walkable(city.bounds)
  for (const [, r] of city.buildings) blocked.add(r)
  const feet = group.getObjectByName('Footfall shadows')
  assert.ok(feet instanceof InstancedMesh)
  assert.ok(group.children.length <= 14)
  const m = new Matrix4()
  for (const { x, z, label } of places) {
    const pavement = paving.sidewalks.filter(([r]) => {
      const b = extent(r)
      return b.left < x + 110 && b.top < z + 110 && b.right > x - 110 && b.bottom > z - 110
    })
    for (const t of [0, 5.25, 10.1, 22.75, 58, 109])
      for (const low of [false, true]) {
        const frame = update(t, x, z, 1.72, low)
        assert.ok(frame)
        const { actors, poses } = frame
        assert.ok(actors.length >= (label === 'CN Tower' ? 9 : 20), label)
        assert.ok(actors.length <= (low ? 50 : 62))
        assert.equal(feet.count, actors.length * 2)
        let triangles = 0
        const rows = new Set<number>()
        for (const mesh of group.children) {
          assert.ok(mesh instanceof InstancedMesh)
          triangles += (mesh.geometry.index.count * mesh.count) / 3
          const rig = mesh.geometry.getAttribute('actor')
          if (!rig) continue
          for (let i = 0; i < mesh.count; i++) {
            const row = rig.getX(i)
            assert.ok(!rows.has(row))
            rows.add(row)
            mesh.getMatrixAt(i, m)
            assert.ok(Math.hypot(m.elements[12] - actors[row].x, m.elements[14] - actors[row].z) < 0.0001)
          }
        }
        assert.equal(rows.size, actors.length)
        assert.ok(triangles <= (low ? 20_000 : 33_000), `${label} uses ${triangles} triangles`)
        for (const [i, p] of actors.entries()) {
          const u = p.x,
            v = p.z
          assert.ok(Math.hypot(u - x, v - z) > 2.65)
          assert.ok(!blocked.blocked(u, v), `pedestrian inside a building near ${label}`)
          assert.ok(
            p.crossing ||
              isVisitorSurface(u, v, p.ground) ||
              inside(refuge, u, v) ||
              pavement.some(([r, ...holes]) => inside(r, u, v) && !holes.some((h) => inside(h, u, v))),
            `off the sidewalk at ${label} (${u},${v})`,
          )
          const row = i * 216
          const opacity = poses[row + 183]
          assert.ok(Number.isFinite(opacity) && opacity >= 0 && opacity <= 1)
          for (let j = 1; j < 9; j++)
            assert.equal(poses[row + 183 + j * 4], opacity, 'the entire silhouette fades together')
          const sole = (joint: number) => poses[row + joint * 12 + 7] - 0.078
          assert.ok(
            Math.abs(Math.min(sole(joints.leftShoe), sole(joints.rightShoe))) < 0.0001,
            'one foot planted throughout the stride',
          )
        }
      }
  }
  update(0, 0, 0, 95, false)
  assert.ok(!group.visible)
})

test('Front and Church have standing groups, a shop queue, two-way foot traffic and protected pedestrian phases', () => {
  const crowd = paths(city, paving)
  const initial = crowd(0, -30.2, 35.45, 0.29, 62)
  const count = (name: string) => initial.filter((p) => p.party === name).length
  assert.ok(count('Rexall') >= 12 && count('Gooderham') >= 4 && count('The Works') >= 4)
  assert.ok(count('Mofer') + count('Wildlife') >= 7 && count('Island') === 2)
  assert.deepEqual(new Set(initial.map((p) => p.activity)), new Set(['talk', 'queue', 'walk', 'look']))
  const directions = new Set<string>()
  for (let frame = 0; frame < 1760; frame++) {
    const t = frame / 10,
      phase = (t + 5) % 44
    const cars = trafficPoses(t, -35, 45, 65)
    const actors = crowd(t, -30.2, 35.45, 0.29, 62)
    for (const p of actors)
      if (p.party === 'Crosswalk') {
        if (p.crossing === 'front') assert.ok(phase >= 0.4 && phase <= 19.8)
        if (p.crossing === 'church') assert.ok(phase >= 22.4 && phase <= 41.8)
        if (p.crossing && p.ground <= -0.11) {
          const axis = p.crossing === 'front' ? Math.cos(p.angle) : Math.sin(p.angle)
          directions.add(p.crossing + Math.sign(axis))
        }
        for (const car of cars) {
          const c = Math.cos(car.angle),
            s = Math.sin(car.angle),
            dx = p.x - car.x,
            dz = p.z - car.z
          assert.ok(
            Math.abs(dx * c + dz * s) > 2.78 || Math.abs(dz * c - dx * s) > 1.23,
            `car ${car.id} overlaps a walker at ${t}s`,
          )
        }
      }
  }
  assert.equal(directions.size, 4)
})

test('pedestrian motion is repeatable and directional shadows follow the sun', () => {
  const sun = new Vector3(-0.81, 0.29, 0.59)
  const { group, update } = createPeople(city, paving, sun)
  const sunShadow = group.getObjectByName('Sun shadows'),
    contact = group.getObjectByName('Footfall shadows')
  assert.ok(sunShadow instanceof InstancedMesh && contact instanceof InstancedMesh)
  const { x, z } = places[0]
  const origin = new Matrix4(),
    cast = new Matrix4()
  const gait = update(10, x, z, 1.75, false)?.poses.slice()
  assert.ok(gait?.every(Number.isFinite))
  contact.getMatrixAt(0, origin)
  sunShadow.getMatrixAt(0, cast)
  assert.ok(cast.elements[12] > origin.elements[12] && cast.elements[14] < origin.elements[14])
  assert.notDeepEqual(update(10.22, x, z, 1.75, false)?.poses, gait)
  sun.x = 0.81
  assert.deepEqual(update(10, x, z, 1.75, false)?.poses, gait)
  sunShadow.getMatrixAt(0, cast)
  assert.ok(cast.elements[12] < origin.elements[12])
  sun.y = -0.4
  update(10, x, z, 1.75, false)
  assert.ok(contact.visible && !sunShadow.visible)
})
