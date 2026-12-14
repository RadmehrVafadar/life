import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGFormat } from 'three'
import { random } from './geo.ts'

// Different integer wave numbers all wrap once across the texture.
// Store the analytic derivatives of the height field in two channels so
// hardware mip filtering also removes distant highlights at grazing angles.
export function lakeNormals() {
  const n = 256,
    count = n * n,
    rng = random(5159)
  const sine = Float32Array.from({ length: n }, (_, i) => Math.sin((i * 2 * Math.PI) / n))
  const gradient = new Float32Array(2 * count)
  for (let i = 0; i < 56; i++) {
    const angle = (i + 0.3 * rng()) * 2.399963
    const k = 4 + 43 * rng() ** 1.4
    const x = Math.round(Math.cos(angle) * k),
      z = Math.round(Math.sin(angle) * k)
    const phase = Math.floor(rng() * n)
    const weight = (0.63 + 0.55 * rng()) / (k * Math.sqrt(1 + 0.04 * k))
    for (let y = 0, j = 0; y < n; ++y) {
      let p = phase + y * z
      for (let u = 0; u < n; u++, p += x) {
        const v = sine[p & (n - 1)] * weight
        gradient[j++] += v * x
        gradient[j++] += v * z
      }
    }
  }
  const data = Uint8Array.from(gradient, (g) => Math.min(255, Math.max(0, Math.round(128 + g * 12))))
  const t = new DataTexture(data, n, n, RGFormat)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
