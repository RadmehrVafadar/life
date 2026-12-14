import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import sharp from 'sharp'
import * as T from 'three'
import { places } from '../src/geo.ts'
import { createProbes } from '../src/probes.ts'

test('each landing has two distinct cube maps in WebGL face order, together below 600 kB', async () => {
  const dir = new URL('../public/reflections/', import.meta.url)
  const names = (await readdir(dir)).filter((name) => name.endsWith('.webp'))
  assert.equal(names.length, (places.length + 1) * 2)
  let bytes = 0
  for (const [i, stop] of [...places, places[0]].entries()) {
    const heritage = i === places.length
    const index = heritage ? 0 : i
    const means = []
    for (const phase of ['day', 'night']) {
      const file = await readFile(new URL(`${index}-${phase}${heritage ? '-heritage' : ''}.webp`, dir))
      if (heritage) assert.ok(!file.equals(await readFile(new URL(`0-${phase}.webp`, dir))))
      bytes += file.length
      const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true })
      const n = 128
      assert.deepEqual([info.width, info.height, info.channels], [3 * n, 2 * n, 1])
      means.push(data.reduce((a, b) => a + b, 0) / data.length)
      // The right edge of +X must line up with the left edge of -Z, etc.
      // Comparing a ring and both poles also catches an accidental Y flip.
      const at = (face: number, x: number, y: number) =>
        data[(Math.floor(face / 3) * n + y) * info.width + (face % 3) * n + x]
      const ring = [0, 5, 1, 4, 0]
      let error = 0
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < 4; i++) error += Math.abs(at(ring[i], n - 1, j) - at(ring[i + 1], 0, j))
        error += Math.abs(at(2, j, n - 1) - at(4, j, 0)) + Math.abs(at(3, j, 0) - at(4, j, n - 1))
      }
      assert.ok(error / (6 * n) < 18, stop.label)
    }
    assert.ok(means[0] > means[1] * 1.7 && means[1] > 10, stop.label)
  }
  assert.ok(bytes < 600000)
})

test('XR maps load on demand, fade through twilight, and release old faces on teleport', async (t) => {
  const sent: string[] = []
  const crops: number[][] = []
  let now = 0
  let closed = 0
  t.mock.method(performance, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    sent.push(url)
    return new Response('probe')
  })
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'createImageBitmap', previous)
    else Reflect.deleteProperty(globalThis, 'createImageBitmap')
  })
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async (_image: unknown, ...args: number[]) => {
      if (args.length === 5) crops.push(args.slice(0, 4))
      return { width: 384, height: 256, close: () => closed++ }
    },
  })
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
  const probe = createProbes()
  const { x, z } = places[0]
  assert.equal(probe(1500, 1700, 1), undefined)
  assert.equal(sent.length, 0)
  for (let i = 0; i < 100; i++) assert.equal(probe(x, z, 1), undefined)
  assert.deepEqual(sent, ['/reflections/0-day.webp'])
  await flush()
  const day = probe(x, z, 1)
  assert.ok(day)
  assert.equal(day.weight, 0)
  assert.deepEqual(day.origin.toArray(), [x, 2.3, z])
  assert.equal(day.texture.colorSpace, T.SRGBColorSpace)
  assert.equal(day.texture.flipY, false)
  assert.equal(day.texture.generateMipmaps, true)
  assert.equal(day.texture.minFilter, T.LinearMipmapLinearFilter)
  assert.deepEqual(
    crops,
    Array.from({ length: 6 }, (_, i) => [(i % 3) * 128, Math.floor(i / 3) * 128, 128, 128]),
  )
  now += 500
  assert.equal(probe(x, z, 1)?.weight, 1)
  const falloff = probe(x + 40, z, 1)?.weight
  assert.ok(falloff && falloff < 1)
  assert.equal(probe(x, z, 0.5)?.weight, 0)
  await flush()
  now += 500
  const night = probe(x, z, 0)
  assert.ok(night)
  assert.equal(night.weight, 1)
  assert.notEqual(night.texture, day.texture)
  assert.equal(closed, 2)
  assert.equal(probe(x, z, 0, true), undefined)
  assert.equal(closed, 14)
  await flush()
  assert.notEqual(probe(x, z, 0, true)?.texture, night.texture)
  assert.equal(probe(places[1].x, places[1].z, 0, true), undefined)
  assert.equal(closed, 21)
  assert.deepEqual(sent, [
    '/reflections/0-day.webp',
    '/reflections/0-night.webp',
    '/reflections/0-night-heritage.webp',
    '/reflections/1-night.webp',
  ])
  assert.equal(probe(1500, 1700, 0), undefined)
  await flush()
  assert.equal(closed, 22)
})

test('an unavailable map falls back to the sky without a fetch on each frame', async (t) => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  const { x, z } = places[0]
  const probe = createProbes()
  assert.equal(probe(x, z, 1), undefined)
  await new Promise<void>((resolve) => setImmediate(resolve))
  for (; now < 30000; now += 10) assert.equal(probe(x, z, 1), undefined)
  assert.equal(fetch.mock.callCount(), 1)
  assert.equal(probe(x, z, 1), undefined)
  assert.equal(fetch.mock.callCount(), 2)
})
