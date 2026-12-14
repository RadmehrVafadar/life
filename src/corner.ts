import {
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three'
import { type Point, random } from './geo.ts'
import { weathered } from './flatiron/materials.ts'
import { Batch, type Vec } from './mesh.ts'

// Pole centres are surveyed in the City topographic layer. Fixtures and
// temporary items are placed by eye from Church and Front street photographs.
const black = 0x24292b
const silver = 0x9d9d94
const cream = 0xf8f4e5
const tau = 2 * Math.PI
const church = 1.275
const front = -0.59
const wellington = -0.294
const forward = church - Math.PI

type Frame = (x: number, y: number, z: number) => Vec
function frame(x: number, z: number, angle: number): Frame {
  const a = Math.cos(angle),
    b = Math.sin(angle)
  return (u, y, d) => [x + a * u - b * d, y, z + b * u + a * d]
}

// A single diffuse atlas preserves legible lettering up close without
// requiring separate meshes or requests for individual signs.
const tiles = {
  church: [0, 0, 768, 160],
  front: [0, 160, 768, 160],
  wellington: [0, 320, 768, 160],
  parking: [0, 480, 512, 512],
  booth: [512, 480, 256, 512],
  banner: [768, 0, 320, 736],
  entry: [1088, 0, 448, 448],
  oneWay: [768, 736, 384, 288],
  restricted: [1152, 736, 384, 288],
  oneWayBegins: [1088, 448, 224, 288],
  permit: [1312, 448, 224, 288],
  warning: [0, 1024, 320, 320],
  speed: [320, 1024, 233, 320],
  passRight: [553, 1024, 233, 320],
  hazard: [786, 1024, 114, 320],
  history: [900, 1024, 472, 320],
  park: [1372, 1024, 164, 320],
} as const
type Sign = keyof typeof tiles
const width = 1536,
  height = 1344

function atlas() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const c = ctx
  const ink = '#181b1c',
    white = '#f6f5ea',
    red = '#cd2a26',
    green = '#40b44f'
  function paint(name: Sign, draw: (w: number, h: number) => void) {
    const [x, y, w, h] = tiles[name]
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.roundRect(3, 3, w - 6, h - 6, 11)
    c.clip()
    draw(w, h)
    c.restore()
  }
  function text(label: string, x: number, y: number, size: number, col = ink, max = 999) {
    c.font = `bold ${size}px Arial, sans-serif`
    c.textAlign = 'center'
    c.fillStyle = col
    c.fillText(label, x, y, max)
  }
  function circle(x: number, y: number, r: number, col: string) {
    c.fillStyle = col
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fill()
  }
  function border(w: number, h: number) {
    c.fillStyle = white
    c.fillRect(0, 0, w, h)
    c.strokeStyle = ink
    c.lineWidth = 5
    c.strokeRect(12, 12, w - 24, h - 24)
  }
  for (const [key, street] of [
    ['church', 'Church St'],
    ['front', 'Front St E'],
    ['wellington', 'Wellington St E'],
  ] as const) {
    paint(key, (w, h) => {
      c.fillStyle = white
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#204892'
      c.fillRect(7, 7, w - 14, h - 14)
      text(street, w / 2, 122, 112, white, w - 85)
      for (const x of [23, w - 23]) circle(x, 82, 5, '#c1c6ca')
    })
  }
  paint('parking', () => {
    circle(256, 256, 252, white)
    circle(256, 256, 245, '#16392b')
    circle(256, 256, 181, white)
    circle(256, 256, 174, green)
    text('P', 255, 326, 258, white)
    text('Toronto', 256, 383, 34, white)
    const title = 'MUNICIPAL  PARKING  '
    for (let i = 0; i < title.length; i++) {
      c.save()
      c.translate(256, 256)
      c.rotate(-1.23 + (i * tau) / title.length)
      text(title[i], 0, -196, 45, white)
      c.restore()
    }
  })
  paint('entry', (w, h) => {
    border(w, h)
    circle(224, 224, 196, red)
    c.fillStyle = white
    c.fillRect(64, 184, 320, 80)
  })
  paint('oneWay', (w, h) => {
    c.fillStyle = ink
    c.fillRect(0, 0, w, h)
    c.fillStyle = white
    c.beginPath()
    c.moveTo(20, 68)
    for (const [x, y] of [
      [222, 68],
      [222, 16],
      [361, 144],
      [222, 272],
      [222, 220],
      [20, 220],
    ])
      c.lineTo(x, y)
    c.fill()
  })
  paint('oneWayBegins', (w, h) => {
    border(w, h)
    text('ONE', 112, 89, 78)
    text('WAY', 112, 166, 77)
    text('BEGINS', 112, 248, 52, ink, 189)
  })
  paint('restricted', (w, h) => {
    border(w, h)
    text('NO', 192, 88, 76)
    text('PEDESTRIAN', 192, 171, 66, ink, 331)
    text('CROSSING', 192, 245, 64, ink, 330)
  })
  paint('permit', (w, h) => {
    border(w, h)
    circle(112, 90, 70, red)
    circle(112, 90, 57, white)
    text('P', 112, 125, 93)
    c.strokeStyle = red
    c.lineWidth = 15
    c.beginPath()
    c.moveTo(64, 42)
    c.lineTo(160, 138)
    c.stroke()
    text('NO STOPPING', 112, 211, 32, red, 186)
    text('7 AM - 6 PM', 112, 252, 28)
  })
  paint('banner', (w, h) => {
    c.fillStyle = '#ede8de'
    c.fillRect(0, 0, w, h)
    const burgundy = '#943649'
    c.fillStyle = burgundy
    c.textAlign = 'center'
    c.font = 'italic 108px Georgia,serif'
    c.fillText('OLD', 160, 175, 275)
    c.font = '84px Georgia,serif'
    c.fillText('TOWN', 160, 257, 286)
    text('T O R O N T O', 160, 306, 32, burgundy, 270)
    c.fillRect(0, 636, w, 100)
    for (let i = 0; i < 4; i++) {
      const y = [538, 473, 399, 544][i]
      c.fillRect(i * 80, y, 79, 640 - y)
      for (let j = 0; j < 3; j++) {
        c.fillStyle = '#eee4d2'
        for (let k = y + 17; k < 620; k += 39) c.fillRect(i * 80 + 11 + j * 21, k, 13, 22)
        c.fillStyle = burgundy
      }
    }
    text('OLD TOWN', 160, 703, 32, white)
  })
  paint('speed', (w, h) => {
    border(w, h)
    text('MAXIMUM', w / 2, 77, 38, ink, w - 45)
    text('40', w / 2, 257, 193, ink, w - 39)
  })
  paint('passRight', (w, h) => {
    border(w, h)
    c.fillStyle = ink
    c.beginPath()
    c.moveTo(31, 32)
    c.lineTo(101, 32)
    c.lineTo(76, 119)
    c.lineTo(31, 119)
    c.fill()
    c.beginPath()
    c.moveTo(111, 86)
    c.lineTo(154, 27)
    c.lineTo(204, 86)
    c.lineTo(111, 86)
    c.fill()
    c.strokeStyle = ink
    c.lineWidth = 29
    c.beginPath()
    c.moveTo(57, 294)
    c.bezierCurveTo(58, 181, 160, 211, 155, 76)
    c.stroke()
  })
  paint('hazard', (w, h) => {
    c.fillStyle = '#e2a445'
    c.fillRect(0, 0, w, h)
    c.fillStyle = ink
    for (let y = -72; y < h; y += 104) {
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(w, y + 107)
      c.lineTo(w, y + 161)
      c.lineTo(0, y + 54)
      c.fill()
    }
  })
  paint('park', (w, h) => {
    c.fillStyle = '#eeb23f'
    c.fillRect(0, 0, w, h)
    text('PARK', w / 2, 92, 63, '#212436', w - 19)
    text('➜  ➜', w / 2, 143, 48, '#ab301f', w - 20)
    for (let y = 177; y < 289; y += 17) c.fillRect(16, y, w - 32, y === 177 ? 11 : 4)
  })
  paint('history', (w, h) => {
    c.fillStyle = '#303947'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#c3c0a8'
    c.lineWidth = 5
    c.strokeRect(10, 10, w - 20, h - 20)
    text('GOODERHAM BUILDING', w / 2, 69, 32, '#e4dabd', w - 48)
    text('1892', w / 2, 109, 25, '#e4dabd')
    const rng = random(1892)
    for (let y = 136; y < 291; y += 13)
      for (let x = 39; x < 410; ) {
        const w = 8 + rng() * 32
        c.fillRect(x, y, w, 3)
        x += w + 6
      }
  })
  paint('warning', (w, h) => {
    const rng = random(67)
    c.fillStyle = '#855341'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#452c20'
    c.lineWidth = 3
    c.strokeRect(5, 5, w - 10, h - 10)
    for (let i = 0; i < 8500; i++) {
      c.fillStyle = i % 2 ? '#50332b40' : '#e1baa639'
      c.fillRect(w * rng(), h * rng(), 2, 2)
    }
    for (let x = 18; x < 315; x += 26)
      for (let y = 18; y < 315; y += 26) {
        circle(x + 2, y + 3, 7, '#452417')
        circle(x, y, 6, '#b07651')
        circle(x, y, 4.2, rng() > 0.7 ? '#674638' : '#946248')
        circle(x - 2.3, y - 3.7, 1.8, '#e2aa8b')
      }
  })
  paint('booth', (w, h) => {
    c.fillStyle = ink
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#e3b42d'
    c.fillRect(6, 8, w - 12, 70)
    text('PAY HERE', 128, 56, 44)
    circle(128, 160, 76, green)
    text('P', 128, 199, 106, white)
    text('Municipal Parking', 128, 282, 31, white, 235)
    c.fillStyle = green
    c.fillRect(5, 330, 246, 174)
    text('Pay with the', 128, 378, 31, white)
    text('Green P', 128, 431, 48, white)
    text('App', 128, 476, 42, white)
  })
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function label(
  batch: Batch,
  tile: Sign,
  p: Frame,
  u: number,
  y: number,
  z: number,
  w: number,
  h: number,
  cloth = false,
) {
  const [x0, y0, tw, th] = tiles[tile]
  const nx = cloth ? 7 : 1,
    ny = cloth ? 8 : 1
  const pt = (a: number, b: number) => {
    const x = a / nx,
      v = b / ny
    const drape = cloth
      ? (Math.sin(x * 7.9) * 0.025 + Math.cos(v * 4.5 + x * 9.2) * 0.021) * (1 - v * v)
      : 0
    return p(u + w * (x - 0.5), y + h * (v - 0.5), z + drape)
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      batch.quad(
        pt(i, j),
        pt(i + 1, j),
        pt(i + 1, j + 1),
        pt(i, j + 1),
        cream,
        0,
        (tw - 8) / width / nx,
        (th - 8) / height / ny,
        (x0 + 4 + ((tw - 8) * i) / nx) / width,
        1 - (y0 + th - 4 - ((th - 8) * j) / ny) / height,
      )
      if (cloth)
        batch.quad(
          pt(i + 1, j),
          pt(i, j),
          pt(i, j + 1),
          pt(i + 1, j + 1),
          cream,
          0,
          (tw - 8) / width / nx,
          (th - 8) / height / ny,
          (x0 + 4 + ((tw - 8) * (nx - 1 - i)) / nx) / width,
          1 - (y0 + th - 4 - ((th - 8) * j) / ny) / height,
        )
    }
}

function posts(m: Batch, signs: Batch) {
  // Hang the double-sided street name from the curved mast, clear of the
  // signal's backplate. The upper clamps follow the arm in fixtures.ts.
  for (const [x, z, bearing, length, key] of [
    [-53.2, 62, -16, 4.8, 'front'],
    [-60.1, 12.9, -17, 4.6, 'wellington'],
    [-58.1, 40.4, -107, 5.8, 'church'],
    [-62.9, 22.5, 73, 4.2, 'church'],
  ] as const) {
    const angle = (bearing * Math.PI) / 180
    const p = frame(x, z, angle)
    m.box(...p(2, 5.11, 0), 1.78, 0.354, 0.044, silver, 0, angle)
    for (const u of [1.45, 2.55]) {
      const top = 4.96 + 0.81 * (1 - (1 - u / length) ** 2)
      m.rod(p(u, 5.26, 0), p(u, top, 0), 0.021, 0.021, silver)
    }
    label(signs, key, p, 2, 5.11, 0.025, 1.78, 0.354)
    label(signs, key, frame(x, z, angle + Math.PI), -2, 5.11, 0.025, 1.78, 0.354)
  }
  function plate(
    x: number,
    z: number,
    angle: number,
    key: Sign,
    h: number,
    w: number,
    t: number,
    side = 0,
  ) {
    const p = frame(x, z, angle)
    const d = side ? 0 : 0.153
    const u = side * (w / 2 + 0.153)
    for (const dv of [-1, 1]) {
      const y = h + dv * t * 0.31
      m.rod(p(0, y, 0), p(u, y, d), 0.024, 0.022, silver)
      m.rod(p(0, y - 0.018, 0), p(0, y + 0.018, 0), 0.141, 0.141, 0x999b95, 12)
    }
    if (key !== 'parking') m.box(...p(u, h, d), w, t, 0.024, silver, 0, angle)
    label(signs, key, p, u, h, d + 0.015, w, t)
    if (side) label(signs, key, frame(x, z, angle + Math.PI), -u, h, 0.015, w, t)
  }
  plate(-38.5, 33.5, forward + 0.19, 'parking', 4.63, 0.695, 0.695, 1)
  plate(-38.5, 33.5, church, 'restricted', 2.89, 0.486, 0.482)
  plate(-58.1, 40.4, forward, 'restricted', 2.91, 0.49, 0.476)
  plate(-25.7, 32.8, 0.984, 'speed', 2.203, 0.482, 0.609)
  plate(-25.7, 32.8, 0.984, 'passRight', 1.562, 0.472, 0.636)
  plate(-25.7, 32.8, 0.984, 'hazard', 0.819, 0.221, 0.802)
  plate(-62.6, 38.4, wellington, 'wellington', 3.56, 1.72, 0.314, -1)
  plate(-62.6, 38.4, forward, 'oneWayBegins', 2.24, 0.42, 0.57)
  plate(-70.1, 55.1, forward + 0.15, 'entry', 2.64, 0.71, 0.71)
  plate(-70.1, 55.1, forward + 0.15, 'oneWay', 3.23, 0.69, 0.337)
  plate(-53.2, 62, church, 'church', 3.52, 1.32, 0.312, -1)
  plate(-43, 64.5, front, 'front', 3.21, 1.39, 0.31, -1)
  plate(-25.8, 45.2, front, 'front', 3.44, 1.38, 0.31, 1)
  plate(-34.3, 14.6, wellington, 'wellington', 3.46, 1.67, 0.31, 1)
  plate(-62.9, 22.5, forward, 'oneWayBegins', 2.86, 0.41, 0.55)
  plate(-60.1, 12.9, forward, 'wellington', 3.59, 1.76, 0.318, -1)
  plate(-53.2, 62, front + Math.PI, 'entry', 2.16, 0.56, 0.56)
  plate(-53.2, 62, front + Math.PI, 'oneWay', 3.933, 0.618, 0.31)
  plate(-32.7, 57.5, front + Math.PI, 'front', 3.72, 1.42, 0.318, -1)
  plate(-93.8, 47.6, wellington + Math.PI, 'permit', 2.5, 0.32, 0.448)
  plate(-62, 70.4, front + Math.PI, 'permit', 2.33, 0.32, 0.444)
  for (const [x, z, angle] of [
    [-57.1, 43.5, forward],
    [-93.8, 47.6, wellington],
    [-62, 70.4, front],
    [-38.5, 33.5, forward],
  ]) {
    const p = frame(x, z, angle)
    m.rod(p(-0.61, 3.93, 0), p(0.61, 3.93, 0), 0.028, 0.028, black)
    for (const s of x === -38.5 ? [1] : [-1, 1])
      label(signs, 'banner', p, s * 0.393, 3.38, 0, 0.455, 1.09, true)
  }
}

const benches: Point[] = [
  [-74.5, 56.99],
  [-97.38, 74.37],
]
const racks: Point[] = [
  [-67.19, 51.56],
  [-69.39, 53.19],
  [-83.12, 64.86],
  [-39.15, 81.45],
  [-38.64, 83.09],
  [-38.11, 84.87],
  [-41.5, 74.44],
]
const planters: Point[] = [
  [-70.29, 49.69],
  [-73.58, 51.86],
  [-76.82, 53.98],
  [-80.18, 56.26],
]
const meters: Point[] = [[-92.01, 72.09]]
const utility: Point = [-64.04, 48.14]
const hydrants: Point[] = [
  [-59.93, 39.07],
  [-59.6, 17.84],
]
const islandBench: Point = [-37.4, 33.92]
const parkingWall: Point = [-79.25, 24.1]

function footprint([x, z]: Point, angle: number, length: number, depth: number) {
  const p = frame(x, z, angle)
  return [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ].flatMap(([a, b]) => {
    const [u, , v] = p((a * length) / 2, 0, (b * depth) / 2)
    return [u, v]
  })
}
export const cornerObstacles = [
  ...benches.map((b) => footprint(b, front, 1.79, 0.61)),
  ...racks.map((b, i) => footprint(b, i >= 3 ? church : front, i === 0 ? 1.84 : 0.5, 0.25)),
  ...planters.map((b) => footprint(b, front, 0.53, 0.5)),
  ...meters.map((b) => footprint(b, front, 0.39, 0.33)),
  footprint(utility, front, 0.72, 0.51),
  ...hydrants.map((h) => footprint(h, front, 0.4, 0.32)),
  footprint(islandBench, church, 4.45, 0.62),
  footprint([-36.89, 34.09], church, 0.65, 0.283),
  footprint(parkingWall, wellington, 4.1, 0.27),
  footprint([-70.24, 20.16], wellington, 1.61, 2.82),
  footprint([-63.789, 20.984], wellington, 0.684, 0.416),
]

function equipment(m: Batch, signs: Batch) {
  for (const [x, z] of meters) {
    const rot = front
    const p = frame(x, z, rot)
    m.box(x, 0.064, z, 0.462, 0.128, 0.402, 0x414647, 0, rot)
    m.box(x, 0.838, z, 0.36, 1.6, 0.312, black, 0, rot)
    m.box(...p(0, 1.616, 0), 0.395, 0.089, 0.361, 0x464748, 0, rot)
    m.box(...p(0, 1.665, 0), 0.361, 0.012, 0.331, 0x132739, 0, rot)
    m.box(...p(0, 1.169, 0.161), 0.321, 0.71, 0.054, 0x474e4f, 0, rot)
    m.box(...p(0, 1.303, 0.196), 0.239, 0.122, 0.014, 0x89a595, 0, rot)
    for (let j = 0; j < 5; j++)
      m.box(...p((j - 2) * 0.054, 1.169, 0.193), 0.039, 0.036, 0.033, j >= 3 ? 0x399258 : 0x8c9d96, 0, rot)
    m.box(...p(-0.059, 1.062, 0.192), 0.153, 0.021, 0.052, 0x111717, 0, rot)
    m.box(...p(0, 0.924, 0.196), 0.28, 0.072, 0.042, 0x202627, 0, rot)
    label(signs, 'booth', p, 0, 0.513, 0.159, 0.283, 0.555)
    label(signs, 'booth', frame(x, z, rot + Math.PI / 2), 0, 1.13, 0.183, 0.252, 0.506)
  }
  const p = frame(...utility, front)
  m.box(...p(0, 0.065, 0), 0.831, 0.13, 0.604, 0x79776e, 0, front)
  m.box(...p(0, 0.7, 0), 0.73, 1.24, 0.529, 0x2b4843, 0, front)
  m.box(...p(0, 1.327, 0), 0.788, 0.073, 0.594, 0x30413e, 0, front)
  for (const s of [-1, 1]) {
    m.box(...p(s * 0.171, 0.717, 0.266), 0.332, 1.087, 0.022, s > 0 ? 0x344c41 : 0x354d43, 0, front)
    m.box(...p(s * 0.036, 0.74, 0.293), 0.021, 0.12, 0.035, silver, 0, front)
    for (let i = 0; i < 7; i++)
      m.box(...p(s * 0.171, 0.98 + 0.032 * i, 0.281), 0.269, 0.016, 0.021, 0x1a302a, 0, front)
    for (let i = 0; i < 4; i++)
      m.box(...p(s * 0.171, 0.258 + 0.032 * i, 0.281), 0.269, 0.016, 0.021, 0x1a302a, 0, front)
  }
  for (const hydrant of hydrants) {
    const h = frame(...hydrant, front)
    const yellow = 0xf5ad18
    for (const [a, b, r, t] of [
      [0, 0.121, 0.18, 0.15],
      [0.121, 0.614, 0.123, 0.127],
      [0.614, 0.681, 0.166, 0.163],
      [0.681, 0.788, 0.143, 0.078],
      [0.788, 0.82, 0.078, 0.004],
      [0.79, 0.872, 0.031, 0.031],
    ]) {
      m.rod(h(0, a, 0), h(0, b, 0), r, t, yellow, 0, 12)
    }
    for (const s of [-1, 1]) {
      m.rod(h(0, 0.48, 0), h(s * 0.213, 0.48, 0), 0.086, 0.081, yellow, 0, 10)
      m.rod(h(s * 0.2, 0.48, 0), h(s * 0.24, 0.48, 0), 0.093, 0.063, yellow, 0, 10)
      m.rod(h(s * 0.24, 0.48, 0), h(s * 0.255, 0.48, 0), 0.063, 0.004, 0xcc811b, 0, 10)
      m.rod(h(s * 0.194, 0.407, 0), h(s * 0.167, 0.252, 0.095), 0.008, 0.008, silver, 0, 3)
      m.rod(h(s * 0.167, 0.252, 0.095), h(0, 0.383, 0.19), 0.008, 0.008, silver, 0, 3)
    }
    m.rod(h(0, 0.435, 0), h(0, 0.435, 0.182), 0.091, 0.097, yellow)
    m.rod(h(0, 0.435, 0.182), h(0, 0.435, 0.21), 0.097, 0.072, black, 0, 10)
    m.rod(h(0, 0.435, 0.21), h(0, 0.435, 0.229), 0.072, 0.001, black, 0, 10)
  }
}

// Street View shows separate tactile mats on the two crossing legs. The
// western face of the refuge has a long stone bench and no crossing.
function island(m: Batch, stone: Batch, signs: Batch) {
  function warningRun([x, z]: Point, [u, v]: Point) {
    const len = Math.hypot(u - x, v - z),
      rot = Math.atan2(v - z, u - x)
    const p = frame(x, z, rot)
    const count = Math.max(1, Math.round(len / 0.607))
    stone.box(...p(len / 2, 0.005, 0), len + 0.014, 0.012, 0.618, 0x563f36, 0, rot)
    for (let j = 0; j < count; j++)
      label(
        signs,
        'warning',
        (s, y, d) => p(s, d, -y),
        (len * (j + 0.5)) / count,
        0,
        0.014,
        len / count - 0.007,
        0.604,
      )
  }
  warningRun([-34.75, 37.27], [-30.55, 35.19])
  warningRun([-35.94, 29.1], [-31.78, 27.8])
  warningRun([-62.01, 37.68], [-59.91, 37.23])
  warningRun([-59.91, 37.23], [-58.56, 37.58])
  warningRun([-59.59, 48.2], [-57.38, 46.13])
  warningRun([-57.38, 46.13], [-56.67, 44.52])
  warningRun([-63.46, 22.62], [-61.53, 22.02])
  warningRun([-61.53, 22.02], [-59.76, 20.85])
  warningRun([-59.76, 20.85], [-58.88, 19.06])
  const bench = frame(...islandBench, church)
  stone.box(...bench(0, 0.079, 0), 4.31, 0.157, 0.504, 0x43413d, 0, church)
  for (const [j, shade] of [0x666463, 0x74706a, 0x696968, 0x72716e, 0x6d6a65].entries()) {
    const u = (j - 2) * 0.89
    stone.box(...bench(u, 0.27, 0), 0.884, 0.333, 0.62, shade, 0, church)
    stone.box(...bench(u, 0.44, 0), 0.872, 0.017, 0.604, shade, 0, church)
  }
  const plaque = frame(-36.89, 34.09, forward)
  for (const u of [-0.279, 0.279]) {
    m.box(...plaque(u, 0.46, -0.04), 0.049, 0.92, 0.072, black, 0, forward)
    m.rod(plaque(u, 0.739, 0.111), plaque(u, 1.028, -0.215), 0.027, 0.027, black)
  }
  const face: Frame = (u, y, d) => plaque(u, 0.927 + y * 0.59 + d * 0.8, d * 0.59 - y * 0.8)
  m.quad(face(0.42, -0.26, 0), face(-0.42, -0.26, 0), face(-0.42, 0.26, 0), face(0.42, 0.26, 0), black)
  label(signs, 'history', face, 0, 0, 0.009, 0.809, 0.525)

  // Thin horizontal, upward-facing caps keep the concentric highlights on
  // the top surface. The normal of a tapered rod points to the side.
  function cap(x: number, y: number, z: number, r: number, c: number, inner = 0) {
    const at = (j: number, radius: number): Vec => [
      x + radius * Math.cos((tau * j) / 18),
      y,
      z - radius * Math.sin((tau * j) / 18),
    ]
    const batch = y < 0 ? stone : m
    for (let j = 0; j < 18; j++) batch.quad(at(j, inner), at(j, r), at(j + 1, r), at(j + 1, inner), c)
  }
  for (const [x, z] of [
    [-38.5, 33.5],
    [-58.1, 40.4],
    [-25.7, 32.8],
    [-28.6, 33.9],
    [-62.9, 22.5],
  ]) {
    const concrete = x === -28.6 || x === -62.9
    const base = concrete ? 0x948e7e : 0x353333
    m.rod([x, 0, z], [x, 0.054, z], 0.263, 0.249, base, 0, 16)
    cap(x, 0.054, z, 0.249, base, 0.14)
    m.rod([x, 0.054, z], [x, 0.113, z], 0.197, 0.149, 0x474744, 0, 16)
    for (let j = 0; j < 6; j++) {
      const u = x + 0.221 * Math.cos((j * tau) / 6),
        v = z + 0.221 * Math.sin((j * tau) / 6)
      m.box(u, 0.069, v, 0.034, 0.03, 0.036, j % 2 ? 0x817c6d : 0x6f7066, 0, (j * tau) / 6)
    }
  }
  for (const [x, z, r, ground] of [
    [-32.02, 33.1, 0.197, 0],
    [-29.83, 31.2, 0.235, 0],
    [-28.14, 32.37, 0.194, 0],
    [-31.05, 29.43, 0.264, 0],
    [-51.26, 62.7, 0.245, 0],
    [-49.84, 60.94, 0.178, 0],
    [-70.92, 23.13, 0.245, 0],
    [-54.98, 39.011, 0.297, -0.12],
    [-54.4, 37.8, 0.288, -0.12],
    [-36.46, 39.11, 0.26, -0.12],
  ]) {
    const rot = x === -31.05 ? church : front
    const p = frame(x, z, rot),
      y = ground + 0.018
    if (x === -31.05) m.box(x, 0.006, z, 0.63, 0.015, 0.63, 0x686055, 0, rot)
    cap(x, y, z, r, 0x3d352e)
    cap(x, y + 0.002, z, r * 0.97, 0x776657, r * 0.89)
    cap(x, y + 0.003, z, r * 0.846, ground < 0 ? 0x312d28 : 0x665546)
    for (let j = -4; j <= 4; j++) {
      const span = 2 * r * Math.sqrt(0.76 ** 2 - (j * 0.17) ** 2)
      const dz = 0.17 * r * j
      const w = ground < 0 ? 0.019 : 0.008
      const bar = ground < 0 ? stone : m
      bar.quad(
        p(-span * 0.5, y + 0.005, dz + w),
        p(span * 0.5, y + 0.005, dz + w),
        p(span * 0.5, y + 0.005, dz - w),
        p(-span * 0.5, y + 0.005, dz - w),
        ground < 0 ? 0x70604d : 0x312b26,
      )
    }
  }
  // Courses at the parking entrance stop short of one another, leaving a
  // rough stepped end to the wall. Their bottom row continues to the drive.
  const q = frame(...parkingWall, wellington)
  const rng = random(60)
  for (const [row, count] of [19, 15, 14, 12, 11].entries()) {
    const offset = (row % 2) * 0.104
    for (let i = 0; i < count; i++) {
      const x = -1.982 + i * 0.218 + offset
      const y = 0.046 + row * 0.079 + (rng() - 0.5) * 0.009
      const tone = [0x834631, 0x9a5336, 0x9a5f44, 0x7f4533, 0x754433][Math.floor(5 * rng())]
      stone.box(...q(x, y, rng() * 0.024), 0.214, 0.075, 0.226, tone, 0, wellington + (rng() - 0.5) * 0.053)
    }
    stone.box(
      ...q(-2.082 + count * 0.109 + offset, 0.083 + row * 0.079, 0),
      count * 0.218 - 0.07,
      0.015,
      0.207,
      0x937562,
      0,
      wellington,
    )
  }
  m.rod(q(-0.53, 0, -0.082), q(-0.53, 1.97, -0.082), 0.047, 0.039, silver)
  const [x, , z] = q(-0.532, 0, -0.042)
  const sign = frame(x, z, wellington - 0.69)
  m.box(...sign(0, 1.48, 0), 0.538, 1.039, 0.052, 0x6e6352, 0, wellington - 0.69)
  label(signs, 'park', sign, 0, 1.48, 0.032, 0.525, 1.03)
}

function furniture(m: Batch, wood: Batch) {
  for (const [x, z] of benches) {
    const p = frame(x, z, front)
    for (let i = 0; i < 6; i++) {
      const shade = [0x805033, 0x996542, 0x704629, 0x845235, 0x895636, 0x805135][i]
      wood.box(...p(0, 0.43, 0.226 - i * 0.08), 1.82, 0.051, 0.072, shade, 0, front)
      wood.box(...p(0, 0.549 + i * 0.069, -0.218 - i * 0.021), 1.82, 0.06, 0.046, shade, 0, front)
    }
    for (const u of [-0.754, 0.754]) {
      m.rod(p(u, 0.046, 0.155), p(u, 0.411, 0.155), 0.036, 0.041, black)
      m.rod(p(u, 0.046, -0.185), p(u, 0.94, -0.36), 0.034, 0.032, black)
      m.box(...p(u, 0.374, 0), 0.058, 0.064, 0.546, black, 0, front)
      m.box(...p(u, 0.034, 0), 0.096, 0.068, 0.519, black, 0, front)
      m.rod(p(u, 0.47, 0.19), p(u, 0.632, 0.19), 0.019, 0.023, black)
      m.rod(p(u, 0.632, 0.19), p(u, 0.65, -0.264), 0.023, 0.027, black)
    }
  }
  for (const [i, [x, z]] of racks.entries()) {
    const p = frame(x, z, i >= 3 ? church : front)
    m.rod(p(0, 0, 0), p(0, 0.78, 0), 0.038, 0.038, 0x605f58, 0, 10)
    m.rod(p(0, 0, 0), p(0, 0.047, 0), 0.112, 0.064, 0x434543, 0, 10)
    m.rod(p(0, 0.776, 0), p(0, 0.802, 0), 0.042, 0.003, silver, 0, 8)
    const circle = (u: number, y: number, d: number, r: number, size: number, color: number, n: number) => {
      const at = (j: number) => p(u + Math.cos((tau * j) / n) * r, y + Math.sin((tau * j) / n) * r, d)
      for (let j = 0; j < n; j++) m.rod(at(j), at(j + 1), size, size, color, 0, 5)
    }
    circle(0, 0.537, 0, 0.201, 0.025, silver, 16)
    if (i !== 0) continue
    for (const u of [-0.532, 0.532]) {
      circle(u, 0.344, 0.138, 0.324, 0.022, 0x221d1b, 22)
      circle(u, 0.344, 0.138, 0.303, 0.008, silver, 18)
      for (let j = 0; j < 12; j++) {
        const t = (tau * j) / 12
        m.rod(
          p(u, 0.344, 0.138),
          p(u + 0.304 * Math.cos(t), 0.344 + 0.304 * Math.sin(t), 0.138),
          0.002,
          0.002,
          silver,
          0,
          3,
        )
      }
    }
    const cherry = 0x9d2a25
    const chainstay = p(-0.532, 0.344, 0.138),
      cog = p(-0.081, 0.305, 0.138)
    const saddle = p(-0.239, 0.823, 0.138),
      head = p(0.341, 0.799, 0.138)
    for (const [a, b] of [
      [chainstay, cog],
      [chainstay, saddle],
      [saddle, head],
      [saddle, cog],
      [cog, head],
      [head, p(0.532, 0.344, 0.138)],
    ]) {
      m.rod(a, b, 0.017, 0.017, cherry)
    }
    m.rod(saddle, p(-0.268, 0.929, 0.138), 0.014, 0.014, silver)
    m.box(...p(-0.245, 0.941, 0.138), 0.207, 0.054, 0.118, 0x35231d, 0, front)
    m.rod(head, p(0.292, 1.037, 0.138), 0.016, 0.016, silver)
    m.rod(p(0.29, 1.037, -0.135), p(0.29, 1.037, 0.421), 0.018, 0.018, black)
    circle(-0.081, 0.305, 0.142, 0.095, 0.012, silver, 12)
    m.rod(cog, p(-0.11, 0.193, 0.172), 0.015, 0.013, silver)
    m.rod(p(-0.11, 0.193, 0.172), p(-0.11, 0.193, 0.295), 0.019, 0.019, black)
  }
  for (const [x, z, y] of [
    [-38.42, 79.92, 0],
    [-36.47, 83.17, -0.12],
    [-37.1, 80.2, -0.12],
  ]) {
    wood.box(x, y + 0.024, z, 0.353, 0.059, 0.341, 0x323134, 0, church - 0.34)
    wood.rod([x, y + 0.041, z], [x, y + 0.448, z], 0.137, 0.027, 0xc95622, 0, 11)
    wood.rod([x, y + 0.041, z], [x, y + 0.075, z], 0.154, 0.141, 0xe1672a, 0, 11)
    wood.rod([x, y + 0.445, z], [x, y + 0.451, z], 0.027, 0.002, 0x6c3222, 0, 11)
  }
}

function baskets(m: Batch, wood: Batch, flowers: Batch) {
  const rand = random(1845)
  function bloom(x: number, y: number, z: number, radius: number) {
    const shades = [0x35472b, 0x4a6429, 0x607938, 0x577028, 0x425428, 0x7f963c]
    const petals = [0xf2ede4, 0xffeadf, 0xc82842, 0xbc204e, 0xfe896d, 0xee5775, 0xad2d68]
    for (let j = 0; j < 124; j++) {
      const a = rand() * tau
      const r = radius * Math.sqrt(rand())
      const tx = x + Math.cos(a) * r,
        tz = z + Math.sin(a) * r
      const ty = y + 0.036 + rand() * 0.13 + 0.16 * (1 - r / radius) - 0.133 * (r > radius * 0.86 ? 1 : 0)
      const dx = 0.063 * Math.cos(a),
        dz = 0.063 * Math.sin(a)
      const dy = 0.087 - rand() * 0.201
      flowers.quad(
        [tx - dx, ty - dy, tz - dz],
        [tx - 0.47 * dz, ty + 0.028, tz + 0.47 * dx],
        [tx + dx, ty + dy, tz + dz],
        [tx + 0.47 * dz, ty - 0.027, tz - 0.47 * dx],
        shades[j % shades.length],
      )
      if (j % 2) continue
      const col = petals[Math.floor(rand() * petals.length)]
      const h = ty + 0.039
      const length = 0.026 + 0.019 * rand()
      for (let k = 0; k < 3; k++) {
        const angle = a + (tau * k) / 3
        const u = length * Math.cos(angle),
          v = length * Math.sin(angle)
        flowers.quad(
          [tx, h - 0.015, tz],
          [tx + u * 0.65 + v * 0.6, h + 0.015, tz + v * 0.65 - u * 0.6],
          [tx + u, h + 0.023, tz + v],
          [tx + u * 0.65 - v * 0.6, h + 0.015, tz + v * 0.65 + u * 0.6],
          col,
        )
      }
    }
  }
  for (const [x, z] of planters) {
    const at = (y: number): Vec => [x, y, z]
    for (const [y, b, r, t] of [
      [0, 0.381, 0.282, 0.331],
      [0.381, 0.778, 0.331, 0.292],
      [0.778, 0.734, 0.292, 0.001],
    ]) {
      wood.rod(at(y), at(b), r, t, 0x724b2c, 0, 16)
    }
    for (const y of [0.053, 0.228, 0.54, 0.75]) {
      const r = 0.336 - Math.abs(y - 0.39) * 0.124
      m.rod(at(y - 0.016), at(y + 0.016), r + 0.003, r + 0.003, 0x38342a, 0, 16)
    }
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16
      const point = (r: number, h: number): Vec => [x + r * Math.cos(a), h, z + r * Math.sin(a)]
      m.rod(point(0.284, 0.01), point(0.331, 0.382), 0.004, 0.004, 0x312018, 0, 3)
      m.rod(point(0.331, 0.382), point(0.292, 0.776), 0.004, 0.004, 0x312018, 0, 3)
    }
    bloom(x, 0.789, z, 0.39)
  }
  for (const [x, z, angle] of [
    [-60.8, 48.9, front],
    [-78.8, 62.1, front],
    [-53.3, 64.5, front],
    [-64.2, 38.8, wellington],
    [-107.1, 51.8, wellington],
    [-16.5, 37.3, front],
  ]) {
    const p = frame(x, z, angle)
    for (const s of [-1, 1]) {
      const u = 0.482 * s
      m.rod(p(0, 3.56, 0), p(u, 3.56, 0), 0.016, 0.016, black)
      m.rod(p(0, 3.21, 0), p(u, 3.56, 0), 0.013, 0.013, black)
      for (let i = 0; i < 3; i++) {
        const a = (tau * i) / 3
        m.rod(
          p(u, 3.56, 0),
          p(u + 0.239 * Math.cos(a), 2.87, 0.239 * Math.sin(a)),
          0.005,
          0.005,
          black,
          0,
          3,
        )
      }
      m.rod(p(u, 2.659, 0), p(u, 2.868, 0), 0.101, 0.286, 0x362921, 0, 9)
      m.rod(p(u, 2.87, 0), p(u, 2.911, 0), 0.306, 0.305, black, 0, 9)
      const [a, b, c] = p(u, 2.824, 0)
      bloom(a, b, c, 0.409)
    }
  }
}

export function createCorner() {
  const group = new Group()
  group.name = 'Church and Front street furniture'
  const m = new Batch(),
    wood = new Batch(),
    flowers = new Batch(),
    signs = new Batch()
  posts(m, signs)
  island(m, wood, signs)
  equipment(m, signs)
  furniture(m, wood)
  baskets(m, wood, flowers)
  const paint = new MeshStandardMaterial({ vertexColors: true, metalness: 0.38, roughness: 0.51 })
  const slats = new MeshStandardMaterial({ vertexColors: true, roughness: 0.79 })
  const leaves = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: DoubleSide })
  const ink = new MeshStandardMaterial({
    map: atlas(),
    roughness: 0.6,
    alphaTest: 0.48,
    vertexColors: true,
  })
  const graphics = signs.mesh(ink)
  const uv = []
  for (let i = 0; i < signs.tiles.length; i += 3) uv.push(signs.tiles[i], signs.tiles[i + 1])
  graphics.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  group.add(
    m.mesh(weathered(paint, 0.43), true),
    wood.mesh(weathered(slats, 0.66), true),
    flowers.mesh(leaves),
    graphics,
  )
  return group
}
