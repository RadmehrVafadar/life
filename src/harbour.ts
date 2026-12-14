import {
  CanvasTexture,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  LOD,
  type Material,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import { type Point, random } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// Simcoe Slip in Toronto's Water Body survey. The head of the slip runs
// from [-942.4, 1112.2] to [-884.6, 1094.5]. Local +z points into the lake.
const x0 = -913.5,
  z0 = 1103.35,
  angle = Math.atan2(-17.7, 57.8)
const cs = Math.cos(angle),
  sn = Math.sin(angle)
function street(u: number, v: number): Point {
  return [x0 + u * cs - v * sn, z0 + v * cs + u * sn]
}
function rectangle(left: number, near: number, right: number, far: number) {
  return [...street(left, near), ...street(right, near), ...street(right, far), ...street(left, far)]
}

// Only the raised portions are obstacles. Keep the flat through-route
// on Queens Quay and the centre of the WaveDeck open to pedestrians.
export const harbourFootprints = [
  rectangle(-27.4, -4.82, -4, 0.6),
  rectangle(4, -4.82, 27.4, 0.6),
  rectangle(-30.1, -0.24, 30.1, 0.45),
  rectangle(-15, -9.93, 15, -9.36),
  rectangle(-56.43, -2.83, -34.35, 66.32),
  rectangle(62.5, 99.4, 82, 131),
  rectangle(40, 106, 62.5, 117),
]

export function omitHarbour(x: number, z: number, height: number) {
  // The survey projects the Concert Stage's open tensile roof into three
  // solid buildings. Retain the land beneath it and replace the gabled shed.
  return (
    (height === 10.8 && Math.hypot(x + 947.6, z - 1147) < 1) ||
    (height === 13.8 && Math.hypot(x + 820.85, z - 1196.6) < 1) ||
    ((height === 19.2 || height === 12.5) && Math.hypot(x + 823.2, z - 1205.7) < 1.2)
  )
}
export const harbourTrees: [number, number, number][] = []
for (const x of [38.6, 54.2]) {
  for (let i = 0; i < 8; i++) {
    const z = 3.7 + i * 7.4
    if (x === 38.6 && z > 47 && z < 56) continue
    harbourTrees.push([...street(x, z), 8 + ((3 * i + Math.round(x)) % 5) * 0.79])
  }
}

const inox = 0xadb6b8,
  white = 0xe6e5d9

// Each board has a different base stain, saw marks, edge bevel, countersunk
// screws and long fibres. Mipmaps keep the narrow joints stable in stereo.
function deckMaterial() {
  const width = 512,
    height = 256
  const rng = random(348)
  const pixels = new Uint8Array(width * height * 4)
  const tint = Array.from({ length: 16 }, () => rng() * 26 - 13)
  const fibre = Array.from({ length: width }, () => rng() * 15 - 7.5)
  for (let x = 0; x < width; x++)
    for (let y = 0; y < height; y++) {
      const i = (x + y * width) * 4,
        s = x % 32
      const f = Math.floor(x + Math.sin((y * Math.PI) / 128 + x * 0.035) * 1.3 + width) % width
      const edge = s === 0 ? 0.24 : s === 1 ? 0.54 : s === 2 ? 1.18 : s === 31 ? 0.83 : 1
      const bolt = Math.hypot(Math.min(Math.abs(s - 6), Math.abs(s - 26)), Math.abs((y % 128) - 64))
      const light =
        (1 + (tint[x >> 5] + fibre[f] + rng() * 19 - 9.5) / 148) *
        edge *
        (bolt < 1.3 ? 0.24 : bolt < 2 ? 1.21 : 1)
      pixels[i] = 156 * light
      pixels[i + 1] = 137 * light
      pixels[i + 2] = 118 * light
      pixels[i + 3] = 255
    }
  const map = new DataTexture(pixels, width, height)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return new MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.009,
    vertexColors: true,
    roughness: 0.76,
    side: DoubleSide,
  })
}

function waveDeck(hardware: Batch) {
  const deck = new Batch()
  // Four successive timber terraces swell from the flat promenade.
  const swell = (u: number) => {
    const t = Math.max(0, 1 - Math.abs(Math.abs(u) - 15.1) / 13.4)
    return t * t * (3 - 2 * t) * (u < 0 ? 1 : 0.89)
  }
  const y = (u: number, row: number) => 0.025 + [0, 0.29, 0.75, 1.44, 2.43][row] * swell(u)
  const limits = [-10, -4.86, -3.7, -2.42, -1.12, 0.7]
  const rows = limits.length - 1
  const n = 60
  const step = 60.5 / n
  for (let i = 0; i < n; i++) {
    const u = -30.25 + i * step,
      v = u + step
    for (let row = 0; row < rows; row++) {
      const a = limits[row],
        b = limits[row + 1]
      const l = y(u, row),
        r = y(v, row)
      deck.quad([u, l, b], [v, r, b], [v, r, a], [u, l, a], 0xffffff)
      if (row > 0 && (l > 0.027 || r > 0.027)) {
        deck.quad([u, y(u, row - 1), a], [u, l, a], [v, r, a], [v, y(v, row - 1), a], 0x9d9284)
        hardware.quad(
          [u, l + 0.009, a],
          [u, l + 0.009, a + 0.041],
          [v, r + 0.009, a + 0.041],
          [v, r + 0.009, a],
          0x563b20,
          S.towerLight,
          0,
          0,
          0.67,
        )
      }
    }
    const z = limits[rows]
    deck.quad([u, -0.2, z], [v, -0.2, z], [v, y(v, 4), z], [u, y(u, 4), z], 0x8a8077)
    const rim = (x: number): Vec => [x, y(x, 4) + 0.98, z - 0.22]
    hardware.rod(rim(u), rim(v), 0.047, 0.047, inox, S.metal, 6)
    if (i % 2 === 0) hardware.rod([u, y(u, 4), z - 0.22], rim(u), 0.034, 0.034, inox, S.metal, 5)
    if (Math.abs(u + 0.5) < 4 || Math.abs(u + 0.5) > 27.5) continue
    const rail = (x: number): Vec => [x, y(x, 2) + 0.84, -2.54]
    hardware.rod(rail(u), rail(v), 0.042, 0.042, inox, S.metal, 5)
    if (i % 2 === 0 || i === 3) hardware.rod([u, y(u, 2), -2.54], rail(u), 0.029, 0.029, inox, S.metal, 4)
    if (i === 25 || i === 56) hardware.rod([v, y(v, 2), -2.54], rail(v), 0.029, 0.029, inox, S.metal, 4)
  }
  // The backless seat at the edge of the through-route is 30 metres long.
  deck.box(0, 0.255, -9.65, 30, 0.47, 0.54, 0xe2cfb1)
  const mesh = deck.mesh(deckMaterial(), true)
  const uv = []
  for (let i = 0; i < deck.coords.length; i += 3) {
    const [x, y, z] = deck.coords.slice(i, i + 3)
    uv.push(x / 2.38, (z + y) / 1.77)
  }
  mesh.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  mesh.name = 'Simcoe WaveDeck'
  return mesh
}

// Marina Four has five floating piers with paired berths and an open fairway
// along the east quay. Powerboats dominate the short slips north of the bridge.
function cruiser(
  b: Batch,
  u: number,
  v: number,
  direction: number,
  length: number,
  sail: boolean,
  rng: () => number,
) {
  const beam = Math.min(1.66, length * 0.165)
  const near = v < 34
  const slant = Math.sin(u * 43.6 + v) * 0.34
  const p = (x: number, y: number, z: number): Vec => [
    u + x * beam + slant * z,
    y,
    v + z * direction * length,
  ]
  const gelcoat = [0xf6f4eb, 0xdcdcd4, 0xebe8df, 0xe4e0cf][Math.floor(rng() * 4)]
  const canvas = [0x182839, 0x252221, 0x194762, 0x113a54, 0x752a2d, 0x343638][Math.floor(rng() * 6)]
  const hull = rng() < 0.45 ? 0xb9b7af : canvas
  const runabout = !sail && Math.sin(u * 0.6 + v) > 0.28
  const deck = (runabout ? 0.29 : 0.49) + length * 0.036
  // Loft the hull through four waterline sections. Pinch the lower
  // chines and lift the bow so the side profile has real sheer.
  const stations = [
    [0, 0.87, 0],
    [0.44, 1, 0.02],
    [0.77, 0.73, 0.09],
    [1, 0.025, 0.31],
  ]
  for (let i = 1; i < stations.length; i++) {
    const [a, ra, ya] = stations[i - 1],
      [c, rc, yc] = stations[i]
    for (const d of [-1, 1]) {
      const waist = (z: number, r: number, h: number) => p(d * r * 0.96, 0.32 + h * 0.52, z)
      b.quad(
        p(d * ra * 0.75, -0.22, a * 0.92),
        p(d * rc * 0.75, -0.22, c * 0.92),
        waist(c, rc, yc),
        waist(a, ra, ya),
        hull,
      )
      b.quad(waist(a, ra, ya), waist(c, rc, yc), p(d * rc, deck + yc, c), p(d * ra, deck + ya, a), gelcoat)
      if (near)
        b.quad(
          p(d * (ra + 0.008), deck + ya, a),
          p(d * (rc + 0.008), deck + yc, c),
          p(d * (rc + 0.008), deck + yc - 0.046, c),
          p(d * (ra + 0.008), deck + ya - 0.046, a),
          canvas,
        )
    }
    b.quad(p(-ra, deck + ya, a), p(ra, deck + ya, a), p(rc, deck + yc, c), p(-rc, deck + yc, c), white)
  }
  b.quad(p(-0.65, -0.2, 0), p(0.65, -0.2, 0), p(0.87, deck, 0), p(-0.87, deck, 0), gelcoat)
  const glass = 0x24333a
  const h = deck + (sail ? 0.42 : (runabout ? 0.26 : 0.63) + rng() * 0.32)
  const wind = h + 0.069
  b.quad(p(-0.85, deck, 0.64), p(0.85, deck, 0.64), p(0.69, h, 0.49), p(-0.69, h, 0.49), glass, S.darkGlass)
  b.quad(p(-0.69, h, 0.49), p(0.69, h, 0.49), p(0.7, wind, 0.49), p(-0.7, wind, 0.49), inox, S.metal)
  if (near) {
    for (const side of [-1, 0, 1]) {
      b.rod(p(side * 0.85, deck, 0.64), p(side * 0.69, wind, 0.49), 0.022, 0.022, white, S.metal, 3)
    }
  }
  for (const side of [-1, 1]) {
    b.quad(
      p(side * 0.85, deck, 0.64),
      p(side * 0.9, deck, 0.18),
      p(side * 0.72, h, 0.22),
      p(side * 0.69, h, 0.49),
      glass,
      S.darkGlass,
    )
    b.quad(
      p(side * 0.97, deck - 0.36, 0.18),
      p(side * 0.855, deck - 0.32, 0.67),
      p(side * 0.88, deck - 0.19, 0.63),
      p(side * 0.974, deck - 0.22, 0.18),
      glass,
      S.darkGlass,
    )
  }
  if (sail) {
    const top = p(0, length * 1.45, 0.55)
    b.rod(p(0, deck, 0.55), top, 0.067, 0.035, inox, S.metal, 5)
    b.rod(p(0, 2.4, 0.55), p(0, 2.26, 0.06), 0.105, 0.15, canvas, 0, 5)
    for (const end of [p(0, deck, 0), p(0, deck, 1), p(-1, deck, 0.48), p(1, deck, 0.48)])
      b.rod(end, top, 0.011, 0.011, inox, S.metal, 3)
    b.quad(p(-0.72, h, 0.22), p(0.72, h, 0.22), p(0.69, h, 0.49), p(-0.69, h, 0.49), white)
  } else {
    const roof = rng() > 0.42 ? wind + 0.38 : wind
    const aft = 0.064 + rng() * 0.11
    const cover = rng() < 0.31 ? gelcoat : canvas
    if (runabout) {
      b.quad(
        p(-0.88, deck + 0.2, 0.08),
        p(0.88, deck + 0.2, 0.08),
        p(0.72, h, 0.47),
        p(-0.72, h, 0.47),
        canvas,
      )
      b.quad(
        p(-0.88, deck + 0.2, 0.08),
        p(0.88, deck + 0.2, 0.08),
        p(0.88, deck, 0.05),
        p(-0.88, deck, 0.05),
        0xa9a49a,
      )
    } else {
      b.quad(
        p(-0.85, roof, aft),
        p(0.85, roof, aft),
        p(0.79, roof + 0.08, 0.52),
        p(-0.79, roof + 0.08, 0.52),
        cover,
      )
      b.quad(
        p(-0.85, roof, aft),
        p(0.85, roof, aft),
        p(0.79, deck + 0.24, 0.07),
        p(-0.79, deck + 0.24, 0.07),
        canvas,
      )
      if (near) {
        b.rod(p(0, roof, 0.27), p(0, roof + 0.46, 0.23), 0.044, 0.036, white, S.metal, 4)
        b.rod(p(0, roof + 0.46, 0.23), p(0, roof + 0.53, 0.23), 0.098, 0.08, 0xfff1d4, S.lamp, 5)
        b.rod(p(-0.62, roof, 0.3), p(-0.67, roof + 1.42, 0.15), 0.016, 0.011, inox, S.metal, 3)
      }
      for (const side of [-1, 1]) {
        b.quad(
          p(side * 0.85, roof, aft),
          p(side * 0.79, roof + 0.08, 0.52),
          p(side * 0.79, roof - 0.063, 0.52),
          p(side * 0.85, roof - 0.15, aft),
          cover,
        )
        b.quad(
          p(side * 0.81, roof, aft),
          p(side * 0.86, deck, 0.072),
          p(side * 0.89, deck, 0.13),
          p(side * 0.83, roof, aft + 0.033),
          inox,
          S.metal,
        )
        if (near)
          b.rod(p(side * 0.81, deck, 0.3), p(side * 0.77, roof, 0.43), 0.025, 0.025, inox, S.metal, 4)
      }
    }
  }
  if (near) {
    // Pulpit, foredeck hatch, fenders and a stern mooring line.
    b.quad(
      p(-0.26, deck + 0.16, 0.72),
      p(0.26, deck + 0.16, 0.72),
      p(0.2, deck + 0.21, 0.84),
      p(-0.2, deck + 0.21, 0.84),
      glass,
      S.darkGlass,
    )
    for (const d of [-1, 1]) {
      b.rod(p(d * 0.85, deck + 0.42, 0.59), p(0, deck + 0.59, 0.99), 0.021, 0.021, inox, S.metal, 3)
      b.rod(p(d * 0.84, deck, 0.59), p(d * 0.85, deck + 0.42, 0.59), 0.021, 0.021, inox, S.metal, 3)
      b.rod(p(d * 0.99, 0.075, 0.32), p(d * 1.04, deck, 0.32), 0.085, 0.12, white, 0, 5)
    }
    b.rod(p(0, deck + 0.21, 0.98), p(0, deck + 0.6, 0.99), 0.021, 0.021, inox, S.metal, 3)
    b.rod(p(0.7, deck, 0.04), p(1.25, 0.3, -0.08), 0.025, 0.023, 0x948474, 0, 3)
  }
}

function marina(b: Batch) {
  const rng = random(975)
  for (const [index, z] of [18, 48, 78, 107, 134].entries()) {
    b.box(-5.3, 0.1, z, 49.8, 0.44, 1.82, 0x91806b)
    for (let j = 0; j < 10; j++) {
      const x = -27.8 + j * 5.04
      if (j % 2 === 0) {
        b.box(x, 0.11, z, 0.47, 0.31, index === 0 ? 14 : 18.2, 0x928471)
        b.box(x, 0.7, z, 0.29, 0.83, 0.32, 0xe5e3d3)
        b.box(x, 1.14, z, 0.32, 0.057, 0.34, 0xffe7ae, S.lamp)
      }
      if (j === 9) continue
      for (const direction of [-1, 1]) {
        if (rng() > 0.69) continue
        const length = (index === 0 ? 6.9 : 9.75) * (0.81 + rng() * 0.28)
        const center = x + 2.4 + (rng() - 0.5) * 0.42
        cruiser(b, center, z + direction * 1.21, direction, length, index >= 3 && rng() > 0.61, rng)
      }
    }
    b.rod([19.15, -0.25, z], [19.15, 1.7, z], 0.16, 0.16, 0x393532, 0, 6)
    b.rod([19.15, 1.7, z], [19.15, 1.98, z], 0.2, 0.01, white, 0, 6)
  }
  // Replace the generic green strip with stone copings, mooring hardware
  // and the actual east and west quay walks.
  for (const d of [-1, 1]) {
    const depth = d < 0 ? 140 : 155
    const width = d < 0 ? 4.36 : 7.85
    const x = d * (30.1 + width / 2)
    b.box(x, -0.05, depth / 2 - 5, width, 0.154, depth + 10, 0xc4bdb2, S.concrete)
    b.box(d * 30.05, -0.053, depth / 2, 0.4, 0.285, depth, 0x847e74)
    for (let z = 5; z < depth; z += 15) {
      b.rod([d * 30.2, 0, z], [d * 30.2, 0.43, z], 0.155, 0.124, 0x303133, S.metal, 5)
      b.rod([d * 30.2, 0.38, z], [d * 30.2, 0.46, z], 0.217, 0.21, 0x53544c, S.metal, 5)
    }
  }
}

// City of Amsterdam pedestrian bridge beside Pier 4. The suspended span
// crosses above the floating dock and has a pylon on each side of the slip.
function bridge(b: Batch) {
  const z = 78
  const level = (x: number) => 0.06 + 3.9 * Math.min(1, (30.4 - Math.abs(x)) / 11)
  for (const d of [-1, 1]) {
    const x = d * 19.4
    for (const v of [z - 1.67, z + 1.67]) {
      b.rod([x, -0.15, v], [x, 13.6, v], 0.2, 0.14, white, S.metal, 6)
      for (const u of [d * 30.4, 0, d * 8])
        b.rod([x, 13.42, v], [u, level(u), v], 0.039, 0.039, white, S.metal, 4)
      if (v < z)
        for (let k = 0; k < 12; k++) {
          const t = (k + 0.5) / 12,
            px = x * (1 - t),
            py = 13.42 * (1 - t) + level(0) * t
          b.quad(
            [px - 0.055, py - 0.13, v],
            [px + 0.055, py - 0.13, v],
            [px + 0.055, py, v],
            [px - 0.055, py, v],
            0xffdaa1,
            S.lamp,
          )
        }
    }
    b.box(x, 13.45, z, 0.28, 0.29, 3.66, white, S.metal)
  }
  const ends = [-30.4, -19.4, 19.4, 30.4]
  for (let j = 1; j < ends.length; j++) {
    const a = ends[j - 1],
      c = ends[j]
    const p = (x: number, h: number, v: number): Vec => [x, level(x) + h, z + v]
    b.quad(p(a, 0, -1.6), p(c, 0, -1.6), p(c, 0, 1.6), p(a, 0, 1.6), 0x8c7b65)
    for (const d of [-1.55, 1.55]) {
      b.quad(p(a, 0, d), p(c, 0, d), p(c, -0.4, d), p(a, -0.4, d), 0xc6bcab)
      for (const h of [0.44, 1.08]) b.rod(p(a, h, d), p(c, h, d), 0.042, 0.042, white, S.metal, 4)
      for (let u = a; u < c; u += 2.45) b.rod(p(u, 0, d), p(u, 1.12, d), 0.039, 0.039, white, S.metal, 4)
    }
  }
}

// John Quay's former warehouse has a glazed gable, a long brick side
// wall, folding lakefront windows, striped sunshades and a slate roof.
function queensHarbour(b: Batch) {
  const mid = -45.39,
    frame = 0x313033,
    west = -56.43,
    east = -34.35
  const near = -2.83,
    far = 66.32
  b.wall(west, near, west, far, 0, 6.2, 0xf7d6b4, S.brick, 16, 1.45)
  b.wall(east, far, east, near, 0, 6.2, 0xd6a88b, S.brick, 16, 1.45)
  for (const x of [west - 0.66, east + 0.66]) {
    b.quad(
      [x, 6.1, near - 0.62],
      [x, 6.1, far + 0.62],
      [mid, 10.8, far + 0.62],
      [mid, 10.8, near - 0.62],
      0x4b4c4f,
      S.metal,
    )
    b.box(x, 6.02, (near + far) / 2, 0.21, 0.28, far - near + 1.26, frame)
    for (let z = near; z < far; z += 2.9)
      b.rod([x, 6.14, z], [mid, 10.84, z], 0.038, 0.038, 0x444445, S.metal, 3)
  }
  for (const z of [near, far]) {
    const f = z === near ? -1 : 1
    b.wall(west, z, east, z, 0, 6.2, 0x344452, S.darkGlass)
    b.quad([west, 6.2, z], [east, 6.2, z], [mid, 10.8, z], [mid, 10.8, z], 0x465153, S.darkGlass)
    for (let j = -6; j <= 6; j++) {
      const x = mid + j * 1.82
      const h = 10.57 - Math.abs(j) * 0.723
      b.box(x, h / 2, z + f * 0.06, j % 3 === 0 ? 0.3 : 0.09, h, 0.21, frame, S.metal)
    }
    b.box(mid, 3.15, z + f * 0.11, 22.2, 0.41, 0.29, frame)
    for (const x of [west - 0.66, east + 0.66])
      b.rod([x, 6.09, z + f * 0.57], [mid, 10.77, z + f * 0.57], 0.21, 0.21, frame, S.metal, 4)
  }
  for (let i = 0; i < 12; i++) {
    const z = 1.9 + i * 5.18
    const high = i < 5 || i > 9
    const left = z + 2.17,
      right = z - 2.17,
      base = high ? 0.56 : 3.42
    const wall = east + 0.05
    if (i % 4 === 1) b.wall(wall, left, wall, right, base, 5.11, 0x33495a, S.darkGlass)
    else {
      // Use the bar and restaurant tiles in the shared shop atlas. Crop
      // differently across the long clerestory and the folding patio doors.
      const flip = i % 3 === 0
      b.wall(
        wall,
        left,
        wall,
        right,
        base,
        5.11,
        0xefdbc6,
        i % 2 === 0 ? 43 : 44,
        flip ? -0.82 : 0.85,
        high ? 0.97 : 0.48,
        flip ? 0.91 : 0.04,
        high ? 0.02 : 0.42,
      )
    }
    b.box(east + 0.095, (5.11 + base) / 2, z, 0.12, 5.11 - base, 0.125, frame, S.metal)
    if (high) b.box(east + 0.11, 2.86, z, 0.14, 0.12, 4.45, frame, S.metal)
    b.box(east + 0.16, 5.19, z, 0.33, 0.18, 4.48, frame, S.metal)
    if (!high) continue
    for (let j = 0; j < 11; j++) {
      const a = z - 2.2 + 0.4 * j
      const color = j % 2 === 0 ? 0x1f5148 : 0xe1dac3
      b.quad(
        [east + 0.12, 5.15, a],
        [east + 1.58, 3.46, a],
        [east + 1.58, 3.46, a + 0.4],
        [east + 0.12, 5.15, a + 0.4],
        color,
      )
      b.quad(
        [east + 1.58, 3.46, a],
        [east + 1.58, 3.16, a],
        [east + 1.58, 3.16, a + 0.4],
        [east + 1.58, 3.46, a + 0.4],
        color,
      )
    }
  }
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#ffe5ae'
  ctx.font = 'bold 110px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.fillText('QUEENS HARBOUR', 519, 104, 985)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const lettering = new Batch()
  const z = 17.8
  lettering.quad(
    [east + 0.69, 6.18, z + 10],
    [east + 0.69, 6.18, z - 10],
    [east - 1.45, 7.1, z - 10],
    [east - 1.45, 7.1, z + 10],
    white,
  )
  const mesh = lettering.mesh(
    new MeshStandardMaterial({
      map,
      alphaTest: 0.38,
      emissiveMap: map,
      emissive: 0xcdad73,
      roughness: 0.68,
      side: DoubleSide,
    }),
  )
  mesh.geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      lettering.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  mesh.name = 'Queens Harbour'
  return mesh
}

// A tensile canopy suspended from masts over the open-air Concert Stage.
function concertStage(b: Batch) {
  b.box(72.2, 4.6, 115.2, 19.4, 9.2, 31.2, 0x4b4946)
  b.box(51.2, 1.4, 111.5, 22.5, 2.85, 11, 0x3e3b39)
  const arc = (t: number, r: number, h: number): Vec => [75 - Math.cos(t) * r, h, 107 + Math.sin(t) * r]
  const span = 24
  for (let i = 0; i < span; i++) {
    const a = (i * Math.PI) / (2 * span),
      c = ((i + 1) * Math.PI) / (2 * span)
    const y = (t: number) => 12.6 + 1.15 * Math.sin(t * 2)
    const corner: Vec = [75, 10.7, 107]
    b.quad(corner, arc(a, 35, y(a)), arc(c, 35, y(c)), arc(c, 35, y(c)), 0xe9e3d3)
    for (const height of [0, -1.3])
      b.rod(arc(a, 35, y(a) + height), arc(c, 35, y(c) + height), 0.112, 0.112, white, S.metal, 4)
    b.rod(
      arc(a, 35, y(a) - (i % 2) * 1.3),
      arc(c, 35, y(c) - (1 - (i % 2)) * 1.3),
      0.078,
      0.078,
      white,
      S.metal,
      4,
    )
    if (i % 4 === 2) {
      const mast = arc(a, 39.6, 19.2)
      b.rod(arc(a, 39.6, 0.05), mast, 0.2, 0.1, white, S.metal, 5)
      b.rod(mast, arc(a, 35, y(a)), 0.035, 0.035, white, S.metal, 3)
      b.rod(mast, arc(a, 7, 11), 0.031, 0.031, white, S.metal, 3)
    }
  }
}

// North-facing outlines of the islands, simplified from the City's
// water-body-4326 survey beyond the 1,800 m cut in city.json.
const islands = [
  [
    -1897, 1800, -2554, 2337, -2503, 2490, -2104, 2804, -1514, 3498, -1335, 3886, -1251, 4100, -712, 4094,
    -501, 3900, 135, 3604, 1241, 2598, 1519, 2121, 1858, 2123, 1921, 1979, 1771, 1800, 1305, 1800, 1293,
    1924, 1365, 2204, 1122, 2583, 596, 3044, 227, 3108, 249, 3304, -283, 3376, -420, 3615, -627, 3551, -680,
    3251, -1062, 3153, -1299, 3110, -1379, 3404, -1348, 2828, -1267, 2714, -1316, 2442, -1233, 2333, -1323,
    2122, -1146, 2035, -1197, 1879, -1524, 1952, -1665, 1800,
  ],
  [-1044, 3057, -787, 3087, -899, 2574, -1068, 2345, -1176, 2538, -1104, 2922],
  [
    -234, 3048, -438, 2922, -393, 2819, -494, 2735, -806, 2789, -741, 2607, -654, 2720, -647, 2611, -828,
    2573, -873, 2666, -809, 2881, -712, 2800, -690, 2889, -771, 2970, -624, 2902, -646, 3092, -755, 3030,
    -737, 3093, -215, 3271, 226, 3264, 102, 3082,
  ],
  [820, 2553, 920, 2679, 1135, 2517, 1273, 2291, 1242, 2080, 1146, 2089],
  [60, 3031, 98, 2877, -16, 2759, -327, 2861, -300, 2991],
  [436, 2907, 187, 2905, 129, 3008, 530, 3011],
  [787, 2663, 649, 2672, 603, 2766, 757, 2853, 859, 2767],
  [706, 2856, 518, 2900, 542, 2803, 421, 2762, 590, 3022],
  [218, 2716, 162, 2822, 470, 2870, 408, 2764],
]

function lake(material: Material) {
  const b = new Batch()
  // Continue the survey to the south without covering any existing quays.
  for (let x = -3550; x < 3300; x += 290)
    for (let z = 1800; z < 4650; z += 290) {
      b.quad(
        [x, -0.133, z],
        [x, -0.133, z + 290],
        [x + 290, -0.133, z + 290],
        [x + 290, -0.133, z],
        0x26434f,
        S.water,
      )
    }
  for (const poly of islands) b.floor([poly], 0.24, 0x555c36, S.turf)
  const rng = random(451)
  const edge = [
    -1630, 2950, -1410, 2770, -1190, 2545, -1060, 2350, -909, 2590, -814, 2580, -700, 2596, -592, 2755,
    -482, 2743, -310, 2865, -60, 2778, 152, 2910, 244, 2730, 500, 2782, 659, 2680, 829, 2650, 947, 2375,
    1167, 2090, 1251, 2105, 1380, 1750, 1630, 1690,
  ]
  let prev: Vec = [edge[0], 16, edge[1]]
  for (let i = 2; i < edge.length; i += 2) {
    const [a, c, x, z] = edge.slice(i - 2, i + 2)
    const n = Math.ceil(Math.hypot(x - a, z - c) / 5.6)
    const crown = (t: number): Vec => {
      const u = a + (x - a) * t
      const h = 14 + 3.9 * Math.sin(u * 0.079) + 3.1 * Math.sin(u * 0.177) + rng() * 5
      return [u, h, c + (z - c) * t + rng() * 8]
    }
    for (let j = 1; j <= n; j++) {
      const p = crown(j / n)
      b.quad(
        [prev[0], -0.21, prev[2]],
        prev,
        p,
        [p[0], -0.21, p[2]],
        rng() > 0.4 ? 0x454e2d : 0x506342,
        S.turf,
      )
      // Coherent normals avoid a row of bright slivers from faraway
      // facets facing directly toward the low sun. Darken the understory.
      for (let k = b.normals.length - 12; k < b.normals.length; k += 3) {
        b.normals[k] = 0
        b.normals[k + 1] = 0.2
        b.normals[k + 2] = -0.98
        if (b.coords[k + 1] < 0) for (let c = 0; c < 3; c++) b.colors[k + c] *= 0.19
      }
      prev = p
    }
  }
  const mesh = b.mesh(material)
  mesh.name = 'Lake Ontario and Toronto Islands'
  return mesh
}

export function createHarbour(material: Material) {
  const root = new Group()
  root.add(lake(material))
  const lod = new LOD()
  lod.position.set(x0, 0, z0)
  lod.rotation.y = -angle
  const detail = new Group()
  const hardware = new Batch()
  detail.add(waveDeck(hardware))
  marina(hardware)
  bridge(hardware)
  concertStage(hardware)
  const lettering = queensHarbour(hardware)
  if (lettering) detail.add(lettering)
  const fittings = hardware.mesh(material, true)
  fittings.name = 'Marina Four'
  detail.add(fittings)
  lod.addLevel(detail, 0)
  lod.addLevel(new Group(), 630, 0.12)
  root.add(lod)
  return root
}
