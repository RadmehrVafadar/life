import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { type City, extent, inside } from '../src/geo.ts'
import { createSankofa } from '../src/sankofa.ts'

test('the Yonge and Dundas screens clear the survey walls, cornices and pavement', () => {
  const city: City = JSON.parse(readFileSync('public/data/city.json', 'utf8'))
  const square = createSankofa(new MeshBasicMaterial(), { value: 1 })
  const [frame, screens] = square.children
  assert.ok(frame instanceof Mesh && screens instanceof Mesh)
  square.updateMatrixWorld()
  const nearby = city.buildings.filter(([, ring]) => {
    const b = extent(ring)
    return b.left < -505 && b.right > -715 && b.top < -740 && b.bottom > -910
  })
  assert.ok(nearby.length > 0)
  const { position, normal } = screens.geometry.attributes
  for (let i = 0; i < position.count; i += 4) {
    const a = square.localToWorld(new Vector3().fromBufferAttribute(position, i))
    const b = square.localToWorld(new Vector3().fromBufferAttribute(position, i + 1))
    const n = new Vector3().fromBufferAttribute(normal, i).transformDirection(square.matrixWorld)
    for (let j = 0; j <= 10; j++) {
      const p = a.clone().lerp(b, j / 10)
      for (const [height, ring] of nearby) {
        if (height > p.y) assert.ok(!inside(ring, p.x, p.z), `screen behind wall at ${p.x}, ${p.z}`)
      }
      p.y += 0.5
      const ray = new Raycaster(p.add(n), n.clone().negate(), 0, 1)
      assert.equal(ray.intersectObject(frame).length, 0, 'steel cuts through the image')
    }
  }
})

test('the lattices and continuous curved LED ribbons fit two draws and a single atlas', () => {
  const square = createSankofa(new MeshBasicMaterial(), { value: 1 })
  assert.equal(square.children.length, 2)
  let triangles = 0
  for (const mesh of square.children) {
    assert.ok(mesh instanceof Mesh)
    mesh.geometry.computeBoundingBox()
    assert.ok(mesh.geometry.boundingBox.min.y > 2.5)
    triangles += mesh.geometry.index.count / 3
  }
  assert.ok(triangles < 2000)
  const boards = square.getObjectByName('Square displays')
  assert.ok(boards instanceof Mesh)
  const { position, uv } = boards.geometry.attributes
  assert.ok(uv.array.every((value: number) => value > 0 && value < 1))
  let seams = 0
  for (let i = 4; i < position.count; i += 4) {
    const a = new Vector3().fromBufferAttribute(position, i - 3)
    const b = new Vector3().fromBufferAttribute(position, i)
    if (!a.equals(b)) continue
    ++seams
    assert.equal(uv.getX(i - 3), uv.getX(i))
    assert.equal(uv.getY(i - 3), uv.getY(i))
  }
  assert.ok(seams >= 24)
})
