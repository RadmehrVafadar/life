// Run from the project root with EMBREE_ROOT pointing to an extracted Embree 4 SDK.
// Windows x64 uses Zig via uvx. Other platforms use CXX or c++.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import { deflateSync } from 'node:zlib'
import { MeshStandardMaterial, ShapeUtils, Vector2, Vector3 } from 'three'
import { createCivic, omitCivic, clipCivic } from '../src/civic.ts'
import { contactKey } from '../src/contact.ts'
import { createCorner } from '../src/corner.ts'
import { createRetail } from '../src/retail.ts'
import { createFlatiron, flatironFootprint } from '../src/flatiron.ts'
import { distanceToSegment, extent, inside } from '../src/geo.ts'
import { createMarket, omitMarket } from '../src/market.ts'
import { createHarbour, omitHarbour } from '../src/harbour.ts'
import { shopFronts } from '../src/shops.ts'
import { createSkyline, omitSkyline } from '../src/skyline.ts'
import { createWellington, omitWellington } from '../src/wellington.ts'
import { createEast, omitEast } from '../src/east.ts'
import { arcade, soffitHeight } from '../src/arcade.ts'
import { alignPoles, bremnerGlobe, globeHeight, hasLantern } from '../src/fixtures.ts'
import { createAquarium, omitAquarium } from '../src/aquarium.ts'
import { createForecourt } from '../src/forecourt.ts'
import { createEsplanade } from '../src/esplanade.ts'

const sdk = process.env.EMBREE_ROOT
if (!sdk) throw new Error('Set EMBREE_ROOT to the extracted Embree 4 SDK directory')
const win = process.platform === 'win32'
const cache = resolve('.cache/bake')
mkdirSync(cache, { recursive: true })
const exe = join(cache, win ? 'bake.exe' : 'bake')
const input = join(cache, 'scene.raw')
const output = join(cache, 'lighting.raw')

const compiler = process.env.CXX ?? (win ? 'uvx' : 'c++')
const flags = ['-std=c++20', '-O3', '-Wall', '-Wextra', '-Wpedantic', '-I', join(sdk, 'include')]
if (compiler === 'uvx') flags.unshift('--from', 'ziglang==0.13.0', 'python', '-m', 'ziglang', 'c++')
const lib = join(sdk, 'lib')
const link = win ? [join(lib, 'embree4.lib')] : ['-pthread', '-L', lib, '-lembree4', `-Wl,-rpath,${lib}`]
execFileSync(compiler, [...flags, 'tools/bake.cpp', ...link, '-o', exe], { stdio: 'inherit' })
if (win) process.env.PATH = join(sdk, 'bin') + delimiter + process.env.PATH

const survey = JSON.parse(readFileSync('public/data/city.json', 'utf8'))
const { bounds, buildings, parks, water } = survey
const { roads, poles } = JSON.parse(readFileSync('public/data/paving.json', 'utf8'))
const shops = JSON.parse(readFileSync('public/data/shops.json', 'utf8'))
const [xMin, zMin, xMax, zMax] = bounds
const span = Math.max(xMax - xMin, zMax - zMin) + 100
const city = [(xMin + xMax - span) / 2, (zMin + zMax - span) / 2, span]
const detail = [-145, -135, 300] // Gooderham Building through to the market entrance

// The tracer consumes tightly packed float32 triangles (positions and diffuse
// reflectance), shared by both cascades. Proxy surfaces have no baked sun colour.
const triangles = []
function quad(a, b, c, d, albedo) {
  triangles.push(...a, ...b, ...c, ...albedo, ...a, ...c, ...d, ...albedo)
}

function polygon(rings, height, top, wall) {
  const contours = rings.map((ring) => {
    const vertices = []
    for (let i = 0; i < ring.length; i += 2) vertices.push(new Vector2(ring[i], ring[i + 1]))
    return vertices
  })
  const faces = ShapeUtils.triangulateShape(contours[0], contours.slice(1))
  const points = contours.flat().map(({ x, y }) => [x, height, y])
  for (const [a, b, c] of faces) triangles.push(...points[a], ...points[b], ...points[c], ...top)
  if (!wall) return
  const cut = arcade(height, rings[0])
  if (cut && height === 20.5) {
    polygon([cut.ceiling], soffitHeight, wall)
    const q = cut.path
    for (const k of [0, q.length - 4])
      quad(
        [q[k], 0, q[k + 1]],
        [q[k], soffitHeight, q[k + 1]],
        [q[k + 2], soffitHeight, q[k + 3]],
        [q[k + 2], 0, q[k + 3]],
        wall,
      )
  }
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const y = cut && 2 * i >= cut.start && 2 * i < cut.end ? soffitHeight : 0
    quad(a, b, [b[0], y, b[2]], [a[0], y, a[2]], wall)
  }
}

function landmark(group) {
  group.updateMatrixWorld()
  const p = new Vector3()
  group.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.bake === false) return
    const { index, attributes } = mesh.geometry
    const { position, color } = attributes
    const tint = mesh.name.endsWith('brick') ? [0.52, 0.15, 0.06] : [0.74, 0.74, 0.74]
    for (let i = 0; i < index.count; i += 3) {
      for (let j = 0; j < 3; j++) {
        p.fromBufferAttribute(position, index.getX(i + j)).applyMatrix4(mesh.matrixWorld)
        triangles.push(p.x, p.y, p.z)
      }
      p.fromBufferAttribute(color, index.getX(i))
      triangles.push(p.x * tint[0], p.y * tint[1], p.z * tint[2])
    }
  })
}

const radius = span * 4
quad(
  [-radius, 0, -radius],
  [-radius, 0, radius],
  [radius, 0, radius],
  [radius, 0, -radius],
  [0.26, 0.25, 0.23],
)
for (const ring of parks) polygon([ring], 0.01, [0.11, 0.18, 0.06])
for (const ring of water) polygon([ring], 0.015, [0.04, 0.07, 0.08])
for (const rings of roads) polygon(rings, 0.02, [0.09, 0.085, 0.08])
const flatiron = flatironFootprint.flat()
for (const [height, raw] of buildings) {
  const ring = clipCivic(height, raw)
  const { x, z } = extent(ring)
  if (
    omitSkyline(x, z, height) ||
    omitCivic(x, z, height) ||
    omitMarket(x, z, height) ||
    omitHarbour(x, z, height) ||
    omitWellington(x, z, height) ||
    omitEast(x, z, height) ||
    omitAquarium(x, z, height) ||
    inside(flatiron, x, z, 1.6)
  )
    continue
  const brick = Math.hypot(ring[0] + 70, ring[1] - 40) < 450 && height < 32
  const albedo = brick ? [0.31, 0.13, 0.08] : height > 50 ? [0.14, 0.18, 0.2] : [0.29, 0.25, 0.21]
  polygon([ring], height, [0.19, 0.19, 0.18], albedo)
}
const detailModels = [createFlatiron(), createCorner(), createRetail()]
const vertices = []
const contactIndex = []
for (const model of detailModels) {
  landmark(model)
  model.traverse((mesh) => {
    if (!mesh.isMesh) return
    const { position, normal } = mesh.geometry.attributes
    contactIndex.push(contactKey(mesh.geometry), position.count)
    for (let i = 0; i < position.count; i++) {
      vertices.push(
        position.getX(i),
        position.getY(i),
        position.getZ(i),
        normal.getX(i),
        normal.getY(i),
        normal.getZ(i),
      )
    }
  })
}
landmark(createSkyline())
landmark(createCivic(new MeshStandardMaterial()))
landmark(createMarket(new MeshStandardMaterial()))
landmark(createHarbour(new MeshStandardMaterial()))
landmark(createWellington(new MeshStandardMaterial()))
landmark(createEast(new MeshStandardMaterial()))
landmark(createAquarium(new MeshStandardMaterial()))
landmark(createForecourt(new MeshStandardMaterial()))
landmark(createEsplanade(new MeshStandardMaterial()))
const geometry = new Float32Array(triangles)
if (!geometry.every(Number.isFinite)) throw new Error('Invalid triangle in scene')
writeFileSync(input, geometry)

// Use the same fixture offsets as the street renderer, plus luminous proxy
// strips attached to each frontage that got a shop sign. Power is a visual
// estimate, independent of any vendor-specific photometry.
const emitters = []
const edges = new Map()
const cell = 48
const key = (x, z) => x + 8192 * z
for (const [, , width, ring] of survey.roads) {
  if (width < 6) continue
  for (let i = 2; i < ring.length; i += 2) {
    const a = ring[i - 2],
      b = ring[i - 1],
      c = ring[i],
      d = ring[i + 1]
    for (let x = Math.floor((Math.min(a, c) - 24) / cell); x <= (Math.max(a, c) + 24) / cell; ++x) {
      for (let z = Math.floor((Math.min(b, d) - 24) / cell); z <= (Math.max(b, d) + 24) / cell; ++z) {
        const id = key(x, z)
        if (!edges.has(id)) edges.set(id, [])
        edges.get(id).push([a, b, c, d])
      }
    }
  }
}
alignPoles(poles)
for (const [x, z, kind] of poles) {
  if (!hasLantern(x, z, kind)) continue
  if (bremnerGlobe(x, z)) {
    emitters.push(x, globeHeight, z, 0, -1, 0, globeHeight * globeHeight * 0.92)
    continue
  }
  let best = Infinity,
    yaw = 0
  for (const [a, b, c, d] of edges.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? []) {
    const distance = distanceToSegment(x, z, a, b, c, d)
    if (distance >= best) continue
    best = distance
    const side = (c - a) * (z - b) - (d - b) * (x - a) > 0 ? -1 : 1
    yaw = Math.atan2(d - b, c - a) + (side * Math.PI) / 2
  }
  const historic = x > -320 && x < 510 && z > -235 && z < 260
  const both = kind === 'both'
  const height = both ? 7.25 : historic ? 4.36 : kind === 'pedestrian' ? 4.8 : 8.65
  const hanging = historic || kind === 'pedestrian'
  const y = hanging ? height + 0.29 - (both ? 1.68 : 0) : height + 0.06
  const u = hanging ? (both ? 1.52 : 0) : 2.6
  emitters.push(x + u * Math.cos(yaw), y, z + u * Math.sin(yaw), 0, -1, 0, y * y * (hanging ? 0.92 : 0.64))
}
const lamps = emitters.length / 7
const frontages = shopFronts(survey, shops)
for (const { edge, width, px, pz } of frontages) {
  for (const end of [-1, 0, 1]) {
    const x = px - edge.dz * 0.52 + edge.dx * end * width * 0.29
    const z = pz + edge.dx * 0.52 + edge.dz * end * width * 0.29
    emitters.push(x, 2.74, z, -edge.dz, -0.28, edge.dx, Math.min(width, 7) * 0.67)
  }
}
console.log(`Baking ${lamps} street lamps and ${frontages.length} storefronts`)
const lights = join(cache, 'lights.raw')
if (!emitters.every(Number.isFinite)) throw new Error('Invalid night emitter')
writeFileSync(lights, new Float32Array(emitters))

const size = 224
const layers = 8
const header = new Float32Array([size, layers, ...city, ...detail])
const vertexFile = join(cache, 'vertices.raw')
const contactFile = join(cache, 'contacts.raw')
if (!vertices.every(Number.isFinite)) throw Error('Non-finite vertex in contact pass')
writeFileSync(vertexFile, new Float32Array(vertices))
execFileSync(exe, [input, output, ...Array.from(header, String), lights, vertexFile, contactFile], {
  stdio: 'inherit',
})
const lighting = readFileSync(output)
const compressed = deflateSync(Buffer.concat([Buffer.from(header.buffer), lighting]), { level: 9 })
mkdirSync('public/lighting', { recursive: true })
const indexData = new Uint32Array([contactIndex.length / 2, ...contactIndex])
const contactBytes = deflateSync(
  Buffer.concat([Buffer.from(indexData.buffer), readFileSync(contactFile)]),
  { level: 9 },
)
writeFileSync('public/lighting/contact.bin', contactBytes)
console.log(`Baked ${vertices.length / 6} local vertices, ${contactBytes.length} bytes on disk`)
writeFileSync('public/lighting/irradiance.bin', compressed)
console.log(`Baked ${triangles.length / 12} triangles, ${compressed.length} bytes on disk`)
