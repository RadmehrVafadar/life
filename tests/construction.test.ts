import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { constructionFootprints, createConstruction } from '../src/construction.ts'
import { inside } from '../src/geo.ts'

test('August scaffolding leaves the turret and park mural visible with a separate detail cutoff', () => {
  const group = createConstruction(new T.MeshBasicMaterial())
  const detail = group.getObjectByName('Scaffold detail')
  const net = group.getObjectByName('Green woven debris screen')
  assert.ok(detail instanceof T.Group)
  assert.ok(net instanceof T.Mesh)
  assert.ok(net.material.transparent && !net.material.depthWrite)
  const box = new T.Box3().setFromObject(group)
  assert.ok(box.max.y > 24.5 && box.max.y < 25, 'cap below the spire')
  assert.ok(box.min.y === 0 && box.min.x < -104 && box.max.x > -62)
  let triangles = 0,
    meshes = 0
  group.traverseVisible((o) => {
    if (!(o instanceof T.Mesh)) return
    meshes++
    const g = o.geometry as T.BufferGeometry
    const pos = g.getAttribute('position')
    for (const a of Object.values(g.attributes)) {
      assert.equal(a.count, pos.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(g.index)
    assert.ok(g.index.array.every((i) => i < pos.count))
    triangles += g.index.count / 3
  })
  assert.equal(meshes, 4)
  assert.ok(triangles < 30000)
  detail.visible = false
  let far = 0
  group.traverseVisible((o) => {
    if (o instanceof T.Mesh) far += o.geometry.index.count / 3
  })
  assert.ok(far > 0 && far < 9000)
  const ray = new T.Raycaster(new T.Vector3(-115, 11, 69.9), new T.Vector3(0.831, 0, -0.556))
  assert.equal(ray.intersectObject(net).filter((hit) => hit.distance < 20).length, 0)
})

test('Pub banners have valid texture space, the east fence blocks entry and Wellington remains walkable', () => {
  const pub = createConstruction(new T.MeshBasicMaterial()).getObjectByName(
    'Flatiron and Firkin construction banners',
  )
  assert.ok(pub instanceof T.Mesh)
  const uv = pub.geometry.getAttribute('uv')
  assert.ok(uv.array.every((v: number) => v >= 0 && v <= 1))
  const blocked = (x: number, z: number) => constructionFootprints.some((r) => inside(r, x, z))
  assert.ok(blocked(-62.55, 44.1))
  assert.ok(!blocked(-30.2, 35.45))
  assert.ok(!blocked(-70, 41.25))
  assert.ok(!blocked(-99.88, 60.8))
})
