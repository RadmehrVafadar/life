import test from 'node:test'
import assert from 'node:assert/strict'
import { LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { lakeNormals } from '../src/water.ts'

test('wind waves vary across both lake axes without single-axis stripes or seams', () => {
  const t = lakeNormals()
  const { data, width: n, height } = t.image
  assert.ok(data)
  assert.equal(height, n)
  assert.equal(t.wrapS, RepeatWrapping)
  assert.equal(t.wrapT, RepeatWrapping)
  assert.equal(t.minFilter, LinearMipmapLinearFilter)
  assert.ok(t.generateMipmaps)
  for (let c = 0; c < 2; c++) {
    const at = (x: number, y: number) => data[2 * ((y % n) * n + (x % n)) + c] - 128
    let dx = 0,
      dz = 0,
      seam = 0,
      power = 0,
      bias = 0
    for (let y = 0; y < n; ++y)
      for (let x = 0; x < n; ++x) {
        const v = at(x, y)
        const a = (at(x + 1, y) - v) ** 2,
          b = (at(x, y + 1) - v) ** 2
        dx += a
        dz += b
        power += v * v
        bias += v
        if (x === n - 1) seam += a
        if (y === n - 1) seam += b
      }
    assert.ok(Math.abs(bias) / n / n < 0.8, 'slopes should have no persistent lean')
    assert.ok(power / n / n > 460 && power / n / n < 2050, 'avoid flat water or clipped slopes')
    assert.ok(dx / dz > 0.2 && dx / dz < 5, 'long regular rows of highlights')
    assert.ok((seam * n) / (dx + dz) < 1.8, 'visible repeating tile boundary')
  }
})
