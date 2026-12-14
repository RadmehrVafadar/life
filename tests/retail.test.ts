import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh, Texture } from 'three'
import { inside } from '../src/geo.ts'
import { createRetail, retailObstacles } from '../src/retail.ts'

test('The two tavern patios and Wildlife sign leave a route past the street bin and bike ring', () => {
  const blocked = (x: number, z: number) => retailObstacles.some((r) => inside(r, x, z, 0.29))
  assert.ok(blocked(-6.4, 34.86))
  assert.ok(blocked(-11.46, 37.89))
  assert.ok(blocked(-18.27, 40.77))
  for (const [x, z] of [
    [-30.2, 35.45],
    [-17.36, 39.3],
    [-19.86, 40.17],
    [-8.85, 36.51],
  ])
    assert.ok(!blocked(x, z))
})

test('The Berczy glass setbacks and the Church side of Mofer extend beyond the old podium', () => {
  const group = createRetail(new Texture(), new Texture())
  const bounds = new Box3().setFromObject(group)
  assert.ok(bounds.max.y > 41 && bounds.max.y < 42)
  let upperFloors = 0,
    churchReturn = 0
  for (const m of group.children) {
    assert.ok(m instanceof Mesh)
    const v = m.geometry.getAttribute('position')
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i),
        y = v.getY(i),
        z = v.getZ(i)
      if (y > 20 && z < 95 && x < -43) upperFloors++
      if (z > 64 && z < 82 && x > -28 && x < -19 && y < 12) churchReturn++
    }
  }
  assert.ok(upperFloors > 1500)
  assert.ok(churchReturn > 500)
})
