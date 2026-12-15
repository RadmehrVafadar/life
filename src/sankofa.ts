import {
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  type Material,
  MeshBasicMaterial,
  SRGBColorSpace,
} from 'three'
import { context2D } from './dom.ts'
import { type Point, random } from './geo.ts'
import { Batch, Surface as S } from './mesh.ts'

// A single static sheet for the LED faces. Leave gutters between posters
// and inset the UVs so mip levels don't pick up the next campaign.
const art = {
  night: [0, 0, 304, 480],
  jazz: [312, 0, 280, 480],
  cinema: [600, 0, 424, 278],
  square: [600, 286, 424, 194],
  ribbon: [0, 488, 1024, 144],
  citrus: [0, 640, 1024, 218],
  mall: [0, 866, 504, 73],
  tenor: [512, 866, 512, 73],
  station: [0, 947, 504, 77],
  festival: [512, 947, 512, 77],
} as const
type Poster = keyof typeof art

function posters() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = context2D(canvas)
  const rand = random(416)
  const cream = '#fff6de'
  function paint(name: Poster, top: string, bottom = top) {
    const [x, y, w, h] = art[name]
    c.restore()
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    const fill = c.createLinearGradient(0, 0, 0, h)
    fill.addColorStop(0, top)
    fill.addColorStop(1, bottom)
    c.fillStyle = fill
    c.fillRect(0, 0, w, h)
  }
  function disc(x: number, y: number, r: number, color: string) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function type(s: string, x: number, y: number, width: number, font: string, color = cream) {
    c.font = font
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(s, x, y, width)
  }

  paint('night', '#17164e', '#fa4161')
  for (let i = 0; i < 90; ++i) disc(rand() * 304, rand() * 265, rand() * 1.3, '#ffeff9')
  disc(146, 288, 124, '#ffbd51')
  for (let i = 0; i < 9; ++i) {
    c.fillStyle = '#ed5f56'
    c.fillRect(0, 246 + 13 * i, 304, i + 1)
  }
  for (const tone of ['#ae305e', '#4a205f', '#12183e']) {
    c.fillStyle = tone
    for (let x = -4; x < 304; x += 11) {
      const h = 20 + rand() * (tone === '#12183e' ? 65 : 109)
      c.fillRect(x, 373 - h, 10 + rand() * 11, h)
    }
  }
  c.fill(
    new Path2D(
      'M112 373L129 218L112 212L110 203H117L120 197H130L134 120L138 197H149L151 203H158L156 212L139 218L154 373Z',
    ),
  )
  c.fillRect(0, 370, 304, 110)
  for (let i = 0; i < 140; ++i) {
    c.fillStyle = i % 4 ? '#773460' : '#fb926d'
    c.fillRect(rand() * 304, 380 + rand() * 100, 5 + rand() * 34, 1 + rand() * 2)
  }
  type('TORONTO', 152, 64, 274, '900 74px Arial')
  type('A F T E R   D A R K', 152, 112, 265, 'bold 20px Arial')

  paint('jazz', '#ef287a', '#6c00be')
  for (let i = 0; i < 12; ++i) {
    c.fillStyle = '#ff6561'
    c.fillRect(i * 37 - 90, 145 + 60 * Math.sin(i * 0.68), 18, 440)
  }
  disc(187, 389, 180, '#101132')
  for (let r = 86; r <= 170; r += 5) {
    c.beginPath()
    c.arc(187, 389, r, 0, Math.PI * 2)
    c.strokeStyle = '#3a3884'
    c.stroke()
  }
  disc(187, 389, 71, '#55ebe0')
  disc(187, 389, 12, '#101132')
  c.translate(138, 86)
  c.rotate(-0.16)
  type('JAZZ', 0, 0, 249, '900 131px Arial')
  type('FEST', 0, 100, 249, '900 131px Arial')
  type('T O R O N T O', 0, 178, 236, 'bold 27px Arial', '#55ebe0')

  paint('cinema', '#092777', '#1584b7')
  for (let i = 0; i < 10; i++) {
    c.fillStyle = '#0e51a0'
    c.fillRect(14 + i * 42, 14, 19, 14)
    c.fillRect(14 + i * 42, 250, 19, 14)
  }
  type('MIDNIGHT', 212, 103, 390, 'italic 900 91px Arial')
  type('M O V I E S', 212, 190, 380, 'bold 62px Arial', '#ffda64')
  paint('square', '#131124')
  for (let i = 0; i < 19; i++) {
    c.fillStyle = ['#ef422a', '#ffb847', '#f06caf'][i % 3]
    c.fillRect(i * 24, 0, 19, 21)
  }
  type('SANKOFA', 212, 87, 389, '900 90px Arial')
  type('S Q U A R E', 212, 153, 378, 'bold 38px Arial', '#ffbc5b')

  paint('ribbon', '#fb123e', '#aa0520')
  for (const x of [82, 642, 950]) {
    c.fillStyle = cream
    c.fill(
      new Path2D(
        `M${x} 10 l12 21 13 -6 -6 39 19 -19 5 10 23 -6 -8 22 8 4 -35 30 3 9 -31 -4 2 23 h-10 l2 -23 -31 4 3 -9 -35 -30 8 -4 -8 -22 23 6 5 -10 19 19 -6 -39 13 6 Z`,
      ),
    )
  }
  type('Canada', 357, 75, 388, 'bold 115px Georgia')
  type('Canada', 810, 74, 213, 'bold 80px Georgia')
  paint('citrus', '#ff6429', '#fd9b24')
  for (let i = 0; i < 32; i++) disc(rand() * 1024, rand() * 218, 5 + rand() * 31, '#ffe4995e')
  for (const x of [74, 483, 977]) {
    disc(x, 113, 127, '#ffde3a')
    disc(x, 113, 111, '#fff2b6')
    for (let i = 0; i < 10; i++) {
      c.beginPath()
      c.moveTo(x, 113)
      c.arc(x, 113, 102, i * 0.628, i * 0.628 + 0.57)
      c.fillStyle = '#ff8720'
      c.fill()
    }
  }
  for (const x of [276, 729]) type('Fizz!', x, 124, 353, 'italic 900 197px Georgia', '#351343')
  paint('mall', '#092632')
  type('EATON CENTRE', 252, 39, 474, 'bold 57px Arial')
  paint('tenor', '#102126')
  type('T H E   T E N O R', 256, 38, 486, 'bold 62px Arial')
  paint('station', '#151924')
  c.fillStyle = '#fbc430'
  c.fillRect(0, 0, 504, 9)
  disc(40, 42, 26, '#fbc430')
  type('1', 40, 45, 33, 'bold 42px Arial', '#191919')
  type('TMU Station', 275, 47, 370, 'bold 54px Arial')
  paint('festival', '#0f1136')
  type('LIVE   AT   THE   SQUARE', 256, 41, 487, 'bold 51px Arial', '#ffbc5b')
  c.restore()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function createSankofa(material: Material, day: { value: number }) {
  // Local axes follow Dundas east and Yonge south from the survey intersection.
  const group = new Group()
  group.name = 'Sankofa Square'
  group.position.set(-619.1, 0, -831)
  group.rotation.y = 0.297
  const frame = new Batch(),
    screens = new Batch()
  const steel = 0x424850
  function display(name: Poster, base: number, top: number, ...path: Point[]) {
    const [u, v, w, h] = art[name]
    const d = [0]
    for (let i = 1; i < path.length; i++)
      d.push(d[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const scale = (w - 6) / d[d.length - 1]
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [a, b] = path[i]
      const length = d[i] - d[i - 1]
      const angle = Math.atan2(b - z, a - x)
      frame.box(
        (x + a) * 0.5 + 0.235 * Math.sin(angle),
        (base + top) * 0.5,
        (z + b) * 0.5 - 0.235 * Math.cos(angle),
        length + 0.14,
        top - base + 0.32,
        0.38,
        0x191e24,
        S.metal,
        angle,
      )
      screens.wall(
        x,
        z,
        a,
        b,
        base,
        top,
        0xffffff,
        0,
        (length * scale) / 1024,
        (h - 6) / 1024,
        (u + 3 + d[i - 1] * scale) / 1024,
        1 - (v + h - 3) / 1024,
      )
    }
  }
  function corner(x: number, z: number, r: number, west: boolean): Point[] {
    return Array.from({ length: 13 }, (_, i) => {
      const t = ((west ? i : 12 - i) * Math.PI) / 24
      return [x + (west ? -1 : 1) * r * Math.cos(t), z + r * Math.sin(t)]
    })
  }
  // The Atrium tower is carried on a steel lattice behind the bank roof.
  for (const x of [-34, -26, -18, -10.6]) {
    for (const z of [-30, -26]) frame.box(x, 32, z, 0.31, 42.2, 0.31, steel, S.metal)
    for (let y = 11; y < 52; y += 6) {
      frame.rod([x, y, -26], [x, y + 6, -30], 0.103, 0.103, steel, S.metal, 4)
      frame.rod([x, y, -30], [x, y + 6, -26], 0.103, 0.103, steel, S.metal, 4)
    }
  }
  display('night', 16.5, 53.5, [-35, -25.45], [-9.4, -25.45])
  display('ribbon', 11.35, 16.97, [-35.7, -9.12], ...corner(-13.1, -13.72, 4.6, false), [-8.5, -25.1])
  for (let i = 0; i < 7; i++) frame.box(-33 + i * 3.4, 11.2, -10.1, 0.18, 0.8, 1.6, steel, S.metal)
  for (const z of [-14, -18, -22]) frame.box(-9.36, 11.2, z, 1.5, 0.8, 0.18, steel, S.metal)

  // The Tenor wraps the north-east corner and steps back above its podium.
  display('citrus', 6.6, 16.64, [10.8, -31.7], ...corner(17.34, -16.96, 6.54, true), [45.1, -10.42])
  display('tenor', 3.98, 6.25, [18, -10.4], [39, -10.4])
  display('cinema', 17, 43.5, [24.9, -10.48], [65.6, -10.12])
  display('jazz', 17, 47.1, [66.2, -10.12], [84.1, 2.56])
  for (let i = 0; i < 7; i++) frame.box(27 + 6 * i, 30, -11.55 + i * 0.05, 0.29, 25, 2, steel, S.metal)
  for (let i = 0; i < 4; i++) frame.box(68 + 5 * i, 32, -10.7 + i * 3.54, 0.29, 29, 3.1, steel, S.metal)

  // Above the Eaton Centre entrance, cantilever the sign off the 12 m roof.
  for (let i = 0; i < 5; i++) {
    const x = -20.3 + i * 0.84,
      z = 19.8 + i * 5
    frame.box(x, 30.3, z, 0.45, 37, 0.45, steel, S.metal)
    for (const y of [13, 27, 40, 48]) frame.box(x + 0.62, y, z, 1.4, 0.36, 0.36, steel, S.metal)
  }
  display('jazz', 15.82, 49.5, [-15, 41.6], [-19, 17.8])
  display('mall', 12.46, 15.45, [-15, 41.6], [-19, 17.8])

  // Keep civic information on the existing subway pavilion, clear of the plaza.
  display('square', 4.15, 8.42, [11.54, 14.45], [12.1, 24.15])
  display('square', 4.15, 8.42, [22.05, 15.45], [11.54, 14.01])
  display('station', 2.74, 3.83, [11.5, 15.7], [11.9, 22.9])
  display('festival', 4.44, 6.89, [50.1, 10.52], [33.5, 10.52])

  const boards = screens.mesh(new MeshBasicMaterial({ map: posters() }))
  boards.name = 'Square displays'
  boards.geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      screens.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  boards.onBeforeRender = () => boards.material.color.setScalar(0.78 + day.value * 0.94)
  group.add(frame.mesh(material, true), boards)
  return group
}
