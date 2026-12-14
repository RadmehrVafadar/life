import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { deflateSync } from 'node:zlib'
import { LinearFilter, RedFormat } from 'three'
import { decodeIrradiance } from '../src/irradiance.ts'

test('Toronto bake decodes on the WebXR texture budget with masked interiors and directional fill', async () => {
  const bytes = readFileSync(new URL('../public/lighting/irradiance.bin', import.meta.url))
  assert.ok(bytes.length < 5 * 1024 * 1024)
  const bake = await decodeIrradiance(new Response(new Uint8Array(bytes)))
  const u = bake.uniforms
  const ground = u.uTorontoGround.value
  const volume = u.uTorontoVolume.value
  const aux = u.uTorontoAux.value
  assert.equal(u.uBakeSun.value, 1)
  assert.equal(aux.format, RedFormat)
  assert.equal(aux.image.width, ground.image.width * 3)
  assert.equal(aux.image.height, aux.image.width)
  assert.equal(aux.magFilter, LinearFilter)
  assert.equal(ground.image.width, volume.image.width * 3)
  assert.equal(ground.image.height, ground.image.width * 2)
  assert.equal(volume.image.depth, 32)
  assert.equal(volume.magFilter, LinearFilter)
  assert.ok(volume.image.width <= 256)

  const sample = (texture: typeof ground | typeof volume, layer: number, x: number, z: number) => {
    const [a, b, span] = u.uTorontoDetail.value.toArray()
    const width = texture.image.width
    const i = Math.floor(((x - a) / span) * width)
    const j = Math.floor(((z - b) / span) * width)
    const offset = 4 * ((layer * width + j) * width + i)
    return (texture.image.data as Uint8Array).subarray(offset, offset + 4)
  }

  // Gooderham is solid up to the roof but the street and the air above it are open.
  assert.equal(sample(ground, 1, -84, 54)[3], 0)
  assert.equal(sample(volume, 16, -84, 54)[3], 0)
  assert.equal(sample(volume, 23, -84, 54)[3], 255)
  // The detailed cascade also reaches Front Street at St. Lawrence Market.
  assert.equal(sample(ground, 1, 110, -59)[3], 255)
  assert.equal(sample(volume, 16, 121, -24)[3], 0)
  assert.equal(sample(volume, 23, 121, -24)[3], 255)
  const street = sample(ground, 1, -30, 33)
  assert.equal(street[3], 255)
  assert.ok(street[2] > street[0])
  assert.ok(street[2] > sample(ground, 1, -92, 35)[2])
  // The dominant light beside the turret arrives from above, to the east.
  const lobe = sample(volume, 24, -60, 43)
  assert.ok(lobe[0] > 128 && lobe[1] > 128)
  // The first moment's alpha records reflected sunlight. Its value is small on
  // the shaded side of Gooderham and positive opposite the sunlit market brick.
  const solar = sample(volume, 24, 110, -59)[3]
  assert.ok(solar > sample(volume, 24, -92, 35)[3] && solar <= 63)
  const detail = (row: number, x: number, z: number) => {
    const [a, b, span] = u.uTorontoDetail.value.toArray()
    const size = ground.image.width
    const i = Math.floor(((x - a) / span + 2) * size)
    const j = Math.floor(((z - b) / span + row) * size)
    return (aux.image.data as Uint8Array)[i + j * aux.image.width]
  }
  assert.ok(detail(1, 110, -59) > detail(1, -92, 35))
  // Sample the pavement around the mast. The centre texel is occupied by
  // the pole's mounting plate and can be shadowed by the street blade.
  const pool = (x: number, z: number) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4
      return detail(2, x + 0.9 * Math.cos(a), z + 0.9 * Math.sin(a))
    }).reduce((a, b) => a + b, 0) / 8
  assert.ok(pool(-58.1, 40.4) > 2 * pool(-50, 35))
  assert.equal(detail(2, -84, 54), 0)
  let disposed = 0
  for (const texture of [volume, ground, aux]) texture.addEventListener('dispose', () => disposed++)
  bake.dispose()
  assert.equal(disposed, 3)
})

test('lighting transport errors and incomplete volumes fail before uploading to the GPU', async () => {
  await assert.rejects(decodeIrradiance(new Response(null, { status: 404 })), /404/)
  const header = new Float32Array([224, 8, -2750, -2700, 4600, -145, -135, 300])
  const clipped = new Uint8Array(deflateSync(new Uint8Array(header.buffer)))
  await assert.rejects(decodeIrradiance(new Response(clipped)), /lighting layout/)
})
