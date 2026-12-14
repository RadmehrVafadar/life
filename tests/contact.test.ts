import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { Mesh, Texture } from 'three'
import { decodeContact } from '../src/contact.ts'
import { createFlatiron } from '../src/flatiron.ts'
import { createCorner } from '../src/corner.ts'
import { createRetail } from '../src/retail.ts'

test('nearby masonry, fire stairs, fixtures and retail align with their traced lighting', async () => {
  const response = new Response(readFileSync('public/lighting/contact.bin'))
  const apply = await decodeContact(response)
  let count = 0,
    occluded = 0,
    lamps = 0
  const texture = new Texture()
  for (const model of [createFlatiron(texture), createCorner(), createRetail(texture, texture)]) {
    model.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return
      const g = mesh.geometry
      assert.ok(apply(g), `Rebuild light data for ${mesh.name || model.name}`)
      const light = g.getAttribute('contactLight')
      for (let i = 0; i < light.count; i++) {
        count++
        const visibility = light.getX(i)
        assert.ok(visibility >= 0.26 && visibility <= 1)
        if (visibility < 0.7) occluded++
        if (light.getY(i) > 0.06) lamps++
      }
    })
  }
  assert.ok(count > 150000 && occluded > 15000 && lamps > 1000)
})
