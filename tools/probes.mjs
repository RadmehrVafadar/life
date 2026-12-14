// With the Vite dev server running, regenerate using node tools/probes.mjs [origin].
// This uses an isolated page and the same scene modules as the interactive tour.
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const origin = new URL(process.argv[2] || 'http://127.0.0.1:5177')
const directory = new URL('../public/reflections/', import.meta.url)
const edge =
  process.platform === 'win32' && existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe')
const size = 128
const browser = await chromium.launch({
  channel: edge ? 'msedge' : undefined,
  args: edge ? ['--enable-gpu', '--use-angle=d3d11'] : ['--enable-unsafe-swiftshader'],
})
const captures = []
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.route('**/capture.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Probe capture</title>' }),
  )
  await page.goto(new URL('/capture.html', origin).href)
  const stops = await page.evaluate(async (size) => {
    // Reuse Vite's resolved Three module, including its version query. A second
    // instance would use a different ShaderChunk registry than the city.
    const source = await (await fetch('/src/surfaces.ts')).text()
    const module = source.match(/from\s*["']([^"']*\/three\.js[^"']*)["']/)?.[1]
    if (!module) throw new Error('Expected a Vite dev server with optimized Three.js dependencies')
    const [T, { loadWorld }, { places }] = await Promise.all([
      import(module),
      import('/src/world.ts'),
      import('/src/geo.ts'),
    ])
    const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' })
    const world = await loadWorld(renderer)
    const { scene, clock, state } = world
    const hour = clock.hour
    const n = size * 2
    // The sRGB attachment converts linear output once, with no film transform.
    // This preserves the dark detail in the night sky and shadowed shop fronts.
    const target = new T.WebGLCubeRenderTarget(n, { colorSpace: T.SRGBColorSpace })
    const camera = new T.CubeCamera(0.47, 2400, target)
    const gl = renderer.getContext()
    renderer.setRenderTarget(target)
    if (
      gl.getFramebufferAttachmentParameter(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING,
      ) !== gl.SRGB
    )
      throw new Error('sRGB capture unavailable')
    renderer.setRenderTarget(null)
    const pixels = new Uint8Array(n * n * 4)
    const linear = Float32Array.from({ length: 256 }, (_, i) => {
      const x = i / 255
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    const encode = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)
    window.captureProbe = (index, night, heritage) => {
      const { x, z } = places[index]
      world.setConstruction(!heritage)
      clock.set(night ? 22 : hour)
      world.step(0, x, z, 2.3, false)
      state.uniforms.uReflect.value = state.uniforms.uLocal.value = 0
      // Keep parked cars and remove moving objects that would freeze in glass.
      scene.getObjectByName('Sidewalk pedestrians').visible = false
      scene.getObjectByName('Moving traffic').visible = false
      for (const vehicle of scene.getObjectByName('Toronto transit').children) {
        vehicle.visible = vehicle.name === 'Parked vehicles'
      }
      camera.position.set(x, 2.3, z)
      camera.update(renderer, scene)
      const rgb = new Uint8ClampedArray(size * size * 6 * 3)
      for (let face = 0; face < 6; ++face) {
        renderer.readRenderTargetPixels(target, 0, 0, n, n, pixels, face)
        // Preserve WebGL face and row order. Each texel is a 2x2 linear-light
        // average, re-encoded for the sRGB texture used by the headset.
        for (let row = 0; row < size; ++row) {
          let from = row * 2 * n * 4
          let to = ((Math.floor(face / 3) * size + row) * 3 + (face % 3)) * size * 3
          for (let col = 0; col < size; ++col, from += 8) {
            for (let c = 0; c < 3; ++c) {
              const a = from + c,
                b = a + n * 4
              const sum =
                linear[pixels[a]] + linear[pixels[a + 4]] + linear[pixels[b]] + linear[pixels[b + 4]]
              rgb[to++] = 255 * encode(sum * 0.25)
            }
          }
        }
      }
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('Cube readback failed')
      let bytes = ''
      for (let i = 0; i < rgb.length; i += 16384)
        bytes += String.fromCharCode(...rgb.subarray(i, i + 16384))
      return btoa(bytes)
    }
    return places
  }, size)

  for (const [index, stop] of [...stops, stops[0]].entries()) {
    const heritage = index === stops.length
    const i = heritage ? 0 : index
    for (const night of [false, true]) {
      const raw = await page.evaluate(
        ([i, night, heritage]) => window.captureProbe(i, night, heritage),
        [i, night, heritage],
      )
      if (errors.length) throw new Error(errors.join('\n'))
      const name = `${i}-${night ? 'night' : 'day'}${heritage ? '-heritage' : ''}.webp`
      const data = await sharp(Buffer.from(raw, 'base64'), {
        raw: { width: 3 * size, height: 2 * size, channels: 3 },
      })
        .webp({ quality: 86, effort: 6, smartSubsample: true })
        .toBuffer()
      captures.push({ name, data })
      console.log(stop.label, name, data.length)
    }
  }
} finally {
  await browser.close()
}
const total = captures.reduce((sum, { data }) => sum + data.length, 0)
if (total > 600000) throw new Error(`Probe download exceeds budget: ${total} bytes`)
await mkdir(directory, { recursive: true })
await Promise.all(captures.map(({ name, data }) => writeFile(new URL(name, directory), data)))
console.log(`Wrote ${captures.length} reflection maps (${total} bytes)`)
