import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { InstancedMesh, Matrix4, Vector3 } from 'three'
import { type City, type Paving, Walkable, extent, inside, places } from '../src/geo.ts'
import { createPeople } from '../src/people.ts'

const load = (name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'))
const city: City = load('city'),
  paving: Paving = load('paving')

test('walkers stay on surveyed sidewalks, outside buildings and clear of the viewer', () => {
  const { group, update } = createPeople(city, paving, new Vector3(-0.81, 0.29, 0.59))
  const blocked = new Walkable(city.bounds)
  for (const [, r] of city.buildings) blocked.add(r)
  const torso = group.getObjectByName('Jackets'),
    shoes = group.getObjectByName('Shoes')
  assert.ok(torso instanceof InstancedMesh && shoes instanceof InstancedMesh)
  const m = new Matrix4()
  assert.ok(group.children.length <= 15)
  for (const { x, z, label } of places) {
    const pavement = paving.sidewalks.filter(([r]) => {
      const b = extent(r)
      return b.left < x + 110 && b.top < z + 110 && b.right > x - 110 && b.bottom > z - 110
    })
    for (const t of [0, 5.25, 10.1, 22.75, 58, 109]) {
      update(t, x, z, 1.72, false)
      assert.ok(torso.count >= (label === 'CN Tower' ? 9 : 20), label)
      assert.equal(shoes.count, torso.count * 2)
      const triangles = group.children.reduce(
        (count, mesh) =>
          count + (mesh instanceof InstancedMesh ? (mesh.geometry.index.count * mesh.count) / 3 : 0),
        0,
      )
      assert.ok(triangles <= 18000, `${label} uses ${triangles} triangles`)
      for (let i = 0; i < torso.count; i++) {
        torso.getMatrixAt(i, m)
        const opacity: number = torso.geometry.getAttribute('walkOpacity').getX(i)
        assert.ok(Number.isFinite(opacity))
        for (const leg of [0, 1])
          assert.equal(
            shoes.geometry.getAttribute('walkOpacity').getX(i * 2 + leg),
            opacity,
            'the entire silhouette fades together',
          )
        const u = m.elements[12],
          v = m.elements[14]
        assert.ok(Math.hypot(u - x, v - z) > 9)
        assert.ok(!blocked.blocked(u, v), `pedestrian inside a building near ${label}`)
        assert.ok(
          pavement.some(([r, ...holes]) => inside(r, u, v) && !holes.some((h) => inside(h, u, v))),
          `off the sidewalk at ${label} (${u},${v})`,
        )
        shoes.getMatrixAt(i * 2, m)
        const y = m.elements[13]
        shoes.getMatrixAt(i * 2 + 1, m)
        assert.ok(Math.min(y, m.elements[13]) < 0.09, 'one foot planted throughout the stride')
      }
    }
    update(15, x, z, 1.7, true)
    assert.ok(torso.count <= 19)
  }
  update(0, 0, 0, 95, false)
  assert.ok(!group.visible)
})

test('pedestrian motion is repeatable and directional shadows follow the sun', () => {
  const sun = new Vector3(-0.81, 0.29, 0.59)
  const { group, update } = createPeople(city, paving, sun)
  const sunShadow = group.getObjectByName('Sun shadows'),
    contact = group.getObjectByName('Footfall shadows'),
    shoes = group.getObjectByName('Shoes')
  assert.ok(
    sunShadow instanceof InstancedMesh &&
      contact instanceof InstancedMesh &&
      shoes instanceof InstancedMesh,
  )
  const { x, z } = places[0]
  const origin = new Matrix4(),
    cast = new Matrix4()
  update(10, x, z, 1.75, false)
  const gait = shoes.instanceMatrix.array.slice()
  contact.getMatrixAt(0, origin)
  sunShadow.getMatrixAt(0, cast)
  assert.ok(cast.elements[12] > origin.elements[12] && cast.elements[14] < origin.elements[14])
  update(10.22, x, z, 1.75, false)
  assert.notDeepEqual(shoes.instanceMatrix.array, gait)
  sun.x = 0.81
  update(10, x, z, 1.75, false)
  assert.deepEqual(shoes.instanceMatrix.array, gait)
  sunShadow.getMatrixAt(0, cast)
  assert.ok(cast.elements[12] < origin.elements[12])
  sun.y = -0.4
  update(10, x, z, 1.75, false)
  assert.ok(contact.visible && !sunShadow.visible)
})
