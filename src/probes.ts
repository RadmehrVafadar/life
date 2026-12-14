import * as T from 'three'
import { places } from './geo.ts'

type Probe = { texture: T.CubeTexture; origin: T.Vector3; weight: number }
type Slot = { ready?: Probe; loaded: number; retry: number }

// One WebP per stop and light state. Match the exact GPU row order written by
// tools/probes.mjs. The glass shader samples this as a raw samplerCube, with
// no environment map transform, X swap, canvas readback or vertical flip.
async function load(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Missing reflection map: ${url}`)
  const options: ImageBitmapOptions = { colorSpaceConversion: 'none' }
  const atlas = await createImageBitmap(await response.blob(), options)
  const faces: ImageBitmap[] = []
  try {
    const size = atlas.width / 3
    if (size !== 128 || atlas.height !== size * 2) throw new Error('Invalid reflection map dimensions')
    for (let i = 0; i < 6; i++) {
      signal.throwIfAborted()
      faces.push(
        await createImageBitmap(atlas, (i % 3) * size, Math.floor(i / 3) * size, size, size, options),
      )
    }
    signal.throwIfAborted()
    const texture = new T.CubeTexture(faces)
    texture.colorSpace = T.SRGBColorSpace
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.needsUpdate = true
    texture.addEventListener('dispose', () => {
      for (const face of faces) face.close()
    })
    return texture
  } catch (error) {
    for (const face of faces) face.close()
    throw error
  } finally {
    atlas.close()
  }
}

// Call only in immersive mode. The day value is the scene's uDay (0..1).
// Keep at most this stop's two cubes, together 1 MiB on the GPU with mips.
export function createProbes() {
  let active = -1,
    uncovered = false
  let controller: AbortController | undefined
  const cache = new Map<string, Slot>()

  function request(index: number, night: boolean, now: number, signal: AbortSignal) {
    const key = (night ? 'night' : 'day') + (uncovered ? '-heritage' : '')
    const previous = cache.get(key)
    if (previous && now < previous.retry) return previous
    const slot: Slot = { loaded: 0, retry: Infinity }
    cache.set(key, slot)
    const { x, z } = places[index]
    load(`/reflections/${index}-${key}.webp`, signal).then(
      (texture) => {
        if (signal.aborted) return texture.dispose()
        slot.loaded = performance.now()
        slot.ready = { texture, origin: new T.Vector3(x, 2.3, z), weight: 0 }
      },
      () => {
        // A missing or interrupted map leaves the live sky reflection intact.
        slot.retry = performance.now() + 30000
      },
    )
    return slot
  }

  return (x: number, z: number, day: number, heritage = false): Probe | undefined => {
    let next = -1,
      nearest = 80 * 80
    for (let i = 0; i < places.length; i++) {
      const p = places[i]
      const distance = (x - p.x) ** 2 + (z - p.z) ** 2
      if (distance < nearest) {
        next = i
        nearest = distance
      }
    }
    const alternate = next === 0 && heritage
    if (next !== active || alternate !== uncovered) {
      controller?.abort()
      for (const slot of cache.values()) slot.ready?.texture.dispose()
      cache.clear()
      active = next
      uncovered = alternate
      controller = next < 0 ? undefined : new AbortController()
    }
    if (!controller) return
    const now = performance.now()
    const night = day < 0.5
    const slot = request(active, night, now, controller.signal)
    // Preload the opposite state only around twilight. Fade through the live
    // sky so the switch uses a single sampler and never cuts day to night.
    const phase = Math.abs(day - 0.5)
    if (phase < 0.16) request(active, !night, now, controller.signal)
    if (!slot.ready || nearest >= 68 * 68) return
    slot.ready.weight =
      (1 - T.MathUtils.smoothstep(Math.sqrt(nearest), 15, 68)) *
      T.MathUtils.smoothstep(phase, 0, 0.34) *
      T.MathUtils.smoothstep(now - slot.loaded, 0, 280)
    return slot.ready
  }
}
