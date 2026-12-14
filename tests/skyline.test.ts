import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Mesh } from 'three'
import { inside } from '../src/geo.ts'
import { Surface } from '../src/mesh.ts'
import { createSkyline, omitSkyline, skylineFootprints } from '../src/skyline.ts'

test('CN Tower and Rogers Centre match the survey and use two batches', () => {
  const landmarks = createSkyline()
  assert.equal(landmarks.children.length, 2)
  const survey = [
    [-1114.35, 696.3, 553.33],
    [-1281.97, 806.79, 94.3],
  ]
  for (const [i, mesh] of landmarks.children.entries()) {
    assert.ok(mesh instanceof Mesh)
    const [x, z, height] = survey[i]
    const bounds = new Box3().setFromObject(mesh)
    assert.ok(Math.abs(bounds.max.y - height) < 0.2)
    assert.equal(bounds.min.y, 0)
    assert.ok(inside(skylineFootprints[i], x, z))
    assert.ok(omitSkyline(x, z, height))
    assert.ok(mesh.geometry.index.count / 3 < 12000)
    for (const name of ['position', 'normal', 'tile', 'color']) {
      assert.ok(mesh.geometry.getAttribute(name).array.every(Number.isFinite))
    }
  }
  assert.equal(omitSkyline(-1043, 715, 13.2), false)
  assert.equal(omitSkyline(-84, 54, 25.4), false)
})

test('CN Tower light tracks, deck rings and antenna retain neutral daylight reflectance', () => {
  const [shaft, stadium] = createSkyline().children
  assert.ok(shaft instanceof Mesh && stadium instanceof Mesh)
  const { position, tile, color } = shaft.geometry.attributes
  const lit = new Set<string>()
  for (let i = 0; i < tile.count; i++) {
    if (tile.getZ(i) !== Surface.towerLight) continue
    const y = position.getY(i)
    assert.ok(tile.getX(i) > 0 && tile.getX(i) < 1)
    assert.ok(Math.max(color.getX(i), color.getY(i), color.getZ(i)) > 0)
    lit.add(y < 332 ? 'track' : y < 369 ? 'deck' : y < 453 ? 'shaft' : 'mast')
  }
  assert.deepEqual(lit, new Set(['track', 'deck', 'shaft', 'mast']))
  const stadiumTile = stadium.geometry.attributes.tile
  for (let i = 0; i < stadiumTile.count; i++) assert.notEqual(stadiumTile.getZ(i), Surface.towerLight)
})
