import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { type BufferGeometry, DataTexture, Mesh, MeshLambertMaterial, Texture } from 'three'
import { berczyTrees } from '../src/berczy.ts'
import { type City, places } from '../src/geo.ts'
import { harbourTrees } from '../src/harbour.ts'
import { medianTrees } from '../src/median.ts'
import { createCanopy, frontTrees } from '../src/trees.ts'

const city: City = JSON.parse(readFileSync(new URL('../public/data/city.json', import.meta.url), 'utf8'))
city.trees.push(...frontTrees, ...medianTrees, ...berczyTrees, ...harbourTrees)
const state = { foliage: new Texture(), uniforms: { uDay: { value: 0.81 }, uTime: { value: 15 } } }

test('trees share two bounded batches at the landings, Berczy and dense northern parks', () => {
  const { group, update } = createCanopy(city, state)
  const locations = [...places, { x: -117, z: 69 }, { x: 495, z: -2420 }, { x: 1085, z: -2170 }]
  for (const low of [true, false])
    for (const { x, z } of locations) {
      update(x, z, 1.68, low)
      assert.ok(group.children.length <= 2)
      let triangles = 0
      for (const mesh of group.children) {
        assert.ok(mesh instanceof Mesh && mesh.castShadow && mesh.receiveShadow)
        const { attributes, index } = mesh.geometry as BufferGeometry
        assert.ok(index)
        const { position, normal, uv } = attributes
        assert.equal(position.count, normal.count)
        assert.equal(uv.count, position.count)
        assert.ok(position.array.every(Number.isFinite) && uv.array.every(Number.isFinite))
        for (let i = 0; i < normal.count; i++) {
          const magnitude = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))
          assert.ok(Math.abs(magnitude - 1) < 0.00001)
        }
        for (const id of index.array) assert.ok(id < position.count)
        triangles += index.count / 3
      }
      assert.ok(triangles < (low ? 10000 : 29000), `${triangles} tree triangles at ${x},${z}`)
    }
})

test('tree roots straddle grade, leaves spread above head height and bark wraps at the seam', () => {
  const { group, update } = createCanopy({ trees: [[0, 0, 8]] }, state)
  update(0, 0, 1.7, true)
  const trunk = group.getObjectByName('Bark and branches')
  const crown = group.getObjectByName('Street canopies')
  assert.ok(trunk instanceof Mesh && crown instanceof Mesh)
  assert.ok(trunk.material instanceof MeshLambertMaterial && trunk.material.map instanceof DataTexture)
  assert.ok(trunk.material.map.generateMipmaps)
  assert.equal(crown.material.map, state.foliage)
  const close = trunk.geometry.index.count
  trunk.geometry.computeBoundingBox()
  crown.geometry.computeBoundingBox()
  const box = trunk.geometry.boundingBox
  assert.ok(box.min.y < -0.12 && box.max.y > 5)
  const canopy = crown.geometry.boundingBox
  assert.ok(canopy.min.y > 1.92 && canopy.max.y > 7.1)
  assert.ok(canopy.max.x - canopy.min.x > 4 && canopy.max.z - canopy.min.z > 4)
  const initial = crown.geometry.attributes.position.array.slice()
  update(3, 1, 1.7, true)
  assert.equal(group.getObjectByName('Street canopies'), crown)
  update(105, 0, 1.7, true)
  const far = group.getObjectByName('Bark and branches')
  assert.ok(far instanceof Mesh && far.geometry.index.count < close / 10)
  update(0, 0, 1.7, true)
  const back = group.getObjectByName('Street canopies')
  assert.ok(back instanceof Mesh)
  assert.deepEqual(back.geometry.attributes.position.array, initial)
})
