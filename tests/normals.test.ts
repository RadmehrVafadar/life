import test from 'node:test'
import assert from 'node:assert/strict'
import { Batch } from '../src/mesh.ts'
import { createCorner } from '../src/corner.ts'
import { Mesh } from 'three'

test('triangle fans keep a finite upward normal when a quad closes at its origin', () => {
  const b = new Batch()
  b.quad([0, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 0], 0x70604d)
  for (let i = 0; i < b.normals.length; i += 3) assert.equal(b.normals[i + 1], 1)
})

test('the Church Street drain caps have unit normals even at the hub', () => {
  let found = 0
  createCorner().traverse((o) => {
    if (!(o instanceof Mesh)) return
    const { position, normal } = o.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      if (Math.hypot(position.getX(i) + 36.46, position.getZ(i) - 39.11) > 0.27 || position.getY(i) > -0.09)
        continue
      found++
      assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5)
    }
  })
  assert.ok(found > 50)
})
