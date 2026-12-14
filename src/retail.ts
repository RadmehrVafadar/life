import {
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three'
import { brickSurface, weathered } from './flatiron/materials.ts'
import { type Point, random } from './geo.ts'
import { Batch, type Vec } from './mesh.ts'

// The Works, 60 Wellington St E, the Berczy, 63 Front St E and 65-69 Front.
// Edges follow the City massing rings. Local positive Z faces the pavement.
export const worksFootprint = [-61, 19, -67.2, -1.2, -75.4, 1.3, -69.2, 21.5]
const moferCorner: Point = [-30.3, 51.4]
const frontWall = bay([-4.3, 35.2], moferCorner)
const patios = [
  [0.24, 3.23],
  [5.94, 8.95],
]
const signPosition = [14.8, 2.66]
function patioRing(x1: number, x2: number, d1: number, d2: number) {
  return [
    [x1, d1],
    [x2, d1],
    [x2, d2],
    [x1, d2],
  ].flatMap(([u, d]) => {
    const [x, , z] = frontWall.p(u, 0, d)
    return [x, z]
  })
}
export const retailObstacles = [
  ...patios.map(([l, r]) => patioRing(l, r, 0.02, 1.81)),
  patioRing(signPosition[0] - 0.41, signPosition[0] + 0.41, signPosition[1] - 0.26, signPosition[1] + 0.26),
]
const black = 0x202224,
  metal = 0x333737,
  pale = 0xe2d4bd,
  silver = 0x96938c
const panels = {
  rexall: [0, 0, 1024, 156],
  doors: [0, 156, 768, 179],
  open: [768, 156, 256, 179],
  works: [0, 335, 784, 177],
  bar: [784, 335, 240, 177],
  mofer: [1024, 0, 1024, 139],
  wildlife: [1024, 139, 512, 89],
  established: [1536, 139, 512, 89],
  tavern: [1024, 228, 284, 284],
  thrift: [1308, 228, 276, 284],
  local: [1584, 228, 464, 81],
  cest: [1584, 309, 384, 203],
  number: [1968, 309, 80, 91],
  openNeon: [1968, 400, 80, 112],
  rewards: [0, 512, 576, 216],
  refill: [576, 512, 576, 216],
  cold: [1152, 512, 576, 216],
  burger: [1728, 512, 320, 216],
  address: [0, 728, 512, 81],
  door65: [0, 809, 114, 112],
  coldBrew: [120, 809, 151, 203],
  wildBlade: [512, 728, 321, 164],
  donate: [512, 892, 180, 127],
  menuBoard: [833, 728, 184, 289],
  wildBoard: [1017, 728, 199, 289],
  flag: [1216, 728, 112, 289],
  hanging: [1328, 728, 720, 296],
  localBoard: [277, 811, 149, 210],
} as const
const interiors = { shop: [0, 1], aisle: [1, 1], dining: [0, 0], cafe: [1, 0] } as const
type Interior = keyof typeof interiors
type Panel = keyof typeof panels
const atlasWidth = 2048,
  atlasHeight = 1024

function frontStreet(c: CanvasRenderingContext2D) {
  c.save()
  const gold = '#dfbc78',
    cream = '#e8dfc3'
  function letters(s: string, key: Panel, font: string, color: string, ratio = 0.73) {
    const [x, y, w, h] = panels[key]
    c.font = font
    c.fillStyle = color
    c.textAlign = 'center'
    c.fillText(s, x + w * 0.5, y + h * ratio, w * 0.95)
  }
  c.fillStyle = '#1c1b1b'
  c.fillRect(1024, 0, 1024, 139)
  c.save()
  c.shadowBlur = 6
  c.shadowOffsetX = 6
  c.shadowOffsetY = 6
  c.shadowColor = '#000'
  c.textAlign = 'left'
  c.fillStyle = gold
  c.font = '900 96px Arial Black, Arial'
  c.fillText('MOFER COFFEE', 1211, 104, 805)
  c.restore()
  c.fillStyle = '#81a652'
  c.beginPath()
  c.arc(1130, 69, 59, 0, Math.PI * 2)
  c.fill()
  c.lineWidth = 4
  c.strokeStyle = cream
  c.stroke()
  c.beginPath()
  c.moveTo(1088, 80)
  c.lineTo(1117, 54)
  c.lineTo(1130, 72)
  c.lineTo(1145, 46)
  c.lineTo(1177, 77)
  c.stroke()
  c.textAlign = 'center'
  c.fillStyle = cream
  c.font = 'bold 16px Arial'
  c.fillText('MOFER', 1131, 100)
  letters('65 Front St.', 'address', 'bold 47px Arial', cream, 0.74)
  letters('65', 'door65', 'bold 74px Arial', cream, 0.78)
  c.fillStyle = '#202327'
  c.fillRect(120, 809, 151, 203)
  c.fillRect(512, 728, 321, 164)
  c.strokeStyle = '#ab956c'
  c.strokeRect(518, 734, 309, 152)
  c.fillStyle = cream
  c.font = 'bold 18px Arial'
  c.fillText('COLD BREW', 195, 842)
  for (const [i, color] of ['#8b4d2d', '#766798', '#95ad57'].entries()) {
    c.fillStyle = color
    c.fillRect(132 + i * 44, 884 - i * 7, 40, 102 + i * 7)
    c.fillStyle = '#e0d2bf'
    c.fillRect(130 + i * 44, 882 - i * 7, 44, 12)
    c.fillStyle = '#ffffff42'
    c.fillRect(138 + i * 44, 897 - i * 7, 6, 78)
  }
  letters('WILDLIFE', 'wildBlade', '900 62px Arial', '#db7663', 0.55)
  letters('Thrift Store', 'wildBlade', 'italic 40px Georgia', '#77c5c5', 0.848)
  letters('PLEASE', 'donate', 'bold 35px Arial', '#ee7143', 0.35)
  letters('DONATE', 'donate', 'bold 35px Arial', '#ee7143', 0.64)
  letters('HERE', 'donate', 'bold 35px Arial', '#ee7143', 0.923)
  for (const key of ['menuBoard', 'wildBoard', 'localBoard'] as const) {
    const [x, y, w, h] = panels[key]
    c.fillStyle = key === 'wildBoard' ? '#38312a' : '#142321'
    c.fillRect(x, y, w, h)
    c.strokeStyle = key === 'wildBoard' ? '#ddd4bf' : '#c3a070'
    c.lineWidth = 7
    c.strokeRect(x + 7, y + 7, w - 14, h - 14)
    if (key === 'wildBoard') {
      letters('WILDLIFE', key, 'bold 41px Arial', '#e88c6a', 0.22)
      letters('Thrift Store', key, 'italic 28px Georgia', '#dfcfac', 0.33)
      letters('Open Daily', key, 'italic 32px Georgia', cream, 0.53)
      letters('THANK YOU', key, 'bold 22px Arial', '#91c1bf', 0.76)
      letters('FOR DONATING', key, 'bold 20px Arial', '#db9482', 0.86)
    } else {
      letters(key === 'localBoard' ? 'c’est what?' : 'BERCZY', key, 'bold 30px Georgia', gold, 0.22)
      letters(key === 'localBoard' ? 'Brew & Pub' : 'T A V E R N', key, '18px Georgia', cream, 0.328)
      for (let i = 0; i < 9; i++) {
        const width = w * (0.55 + 0.18 * Math.sin(i * 31.29))
        c.fillStyle = i % 3 === 0 ? '#d2a266' : '#ece1cbc4'
        c.fillRect(x + w / 2 - width / 2, y + h * (0.438 + i * 0.054), width, 3)
      }
    }
  }
  c.fillStyle = '#24558b'
  c.fillRect(1216, 728, 112, 289)
  letters('c’est what?', 'flag', 'bold 20px Georgia', cream, 0.144)
  letters('↓', 'flag', 'bold 126px Georgia', gold, 0.696)
  letters('CRAFT', 'flag', 'bold 23px Arial', cream, 0.823)
  letters('BEER', 'flag', 'bold 23px Arial', cream, 0.91)
  hangingBasket(c)
  c.fillStyle = '#30302d'
  c.fillRect(1024, 139, 1024, 89)
  c.fillRect(1584, 228, 464, 81)
  letters('W I L D L I F E   T H R I F T', 'wildlife', 'bold 35px Arial', gold, 0.663)
  letters('S T O R E  E S T .  1 9 9 7', 'established', 'bold 34px Arial', gold, 0.663)
  letters('Local Flavour Since 1988', 'local', 'bold 41px Georgia, serif', cream, 0.68)
  c.beginPath()
  c.arc(1166, 370, 137, 0, Math.PI * 2)
  c.fillStyle = '#16362e'
  c.fill()
  c.strokeStyle = gold
  c.lineWidth = 4
  c.stroke()
  letters('THE', 'tavern', '23px Georgia, serif', gold, 0.386)
  letters('BERCZY', 'tavern', 'bold 57px Georgia, serif', gold, 0.594)
  letters('T A V E R N', 'tavern', 'bold 17px Arial', gold, 0.714)
  c.fillStyle = '#225487'
  c.fillRect(1584, 309, 384, 203)
  letters('c’est what?', 'cest', 'bold 65px Georgia, serif', cream, 0.54)
  letters('Brew · Wine · Pub', 'cest', '30px Arial', cream, 0.801)
  letters('67', 'number', '54px Arial', cream)
  c.shadowColor = '#ff644c'
  c.shadowBlur = 18
  letters('Wildlife', 'thrift', 'italic 76px Georgia, serif', '#ff7c54', 0.411)
  c.shadowColor = '#36e3fc'
  letters('THRIFT', 'thrift', 'bold 53px Arial', '#55edff', 0.646)
  letters('STORE', 'thrift', 'bold 53px Arial', '#e4ffff', 0.847)
  letters('OPEN', 'openNeon', 'bold 27px Arial', '#dfffff')
  c.restore()
}

// Geraniums and trailing white alyssum hang from two rings below each of
// the old cast-iron lamp heads. Leave a clear border around this alpha cell.
function hangingBasket(c: CanvasRenderingContext2D) {
  const rng = random(141)
  c.save()
  const [x, y, w, h] = panels.hanging
  c.beginPath()
  c.rect(x + 5, y + 5, w - 10, h - 10)
  c.clip()
  c.translate(x + w / 2, y + h * 0.455)
  for (let j = 0; j < 1070; j++) {
    const a = rng() * Math.PI * 2
    const r = Math.sqrt(rng())
    const u = Math.cos(a) * r * 311
    const v = Math.sin(a) * r * 98 + 24 * Math.cos(u / 21)
    c.beginPath()
    c.ellipse(u, v, 8 + rng() * 15, 4 + rng() * 8, a + rng(), 0, Math.PI * 2)
    c.fillStyle = ['#384c21', '#425424', '#293719', '#55612f', '#79903e'][j % 5]
    c.fill()
  }
  for (let j = 0; j < 121; j++) {
    const cx = (rng() - 0.5) * 596,
      cy = (rng() - 0.5) * 154 + 24 * Math.cos(cx / 25)
    const red = cy < -7 && rng() > 0.32
    for (let i = 0; i < 17; i++) {
      const a = i * 2.39996,
        r = Math.sqrt(i) * 6.7
      const dx = cx + Math.cos(a) * r,
        dy = cy + Math.sin(a) * r
      c.beginPath()
      c.arc(dx, dy, (red ? 8 : 4) + rng() * 4, 0, Math.PI * 2)
      c.fillStyle = (
        red ? ['#b51b14', '#dd3528', '#a91d13', '#ed4a33'] : ['#ecd7ef', '#efdfe9', '#faf6f2', '#9993ac']
      )[Math.floor(rng() * 4)]
      c.fill()
    }
  }
  c.restore()
}

function displays() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = atlasWidth
  canvas.height = atlasHeight
  const c = canvas.getContext('2d')
  if (!c) return null
  const teal = '#188f90'
  c.fillStyle = teal
  c.fillRect(0, 0, 1024, 156)
  c.fillRect(768, 156, 256, 179)
  c.fillStyle = '#fffef5'
  c.font = 'bold 103px Arial'
  c.fillText('Rexall', 288, 111, 246)
  c.font = '54px Arial'
  c.fillText('Drugstore', 549, 111, 198)
  c.font = 'bold 192px Arial'
  c.strokeStyle = '#05625c'
  c.lineWidth = 8
  c.textAlign = 'center'
  c.strokeText('Rexall', 384, 314, 723)
  c.fillText('Rexall', 384, 314, 723)
  c.font = 'bold 62px Arial'
  c.fillText('OPEN', 896, 229)
  c.fillText('LATE', 896, 303)
  c.save()
  const plate = c.createLinearGradient(0, 335, 0, 512)
  plate.addColorStop(0, '#3e3936')
  plate.addColorStop(0.06, '#28282a')
  plate.addColorStop(0.22, '#211f20')
  plate.addColorStop(0.93, '#100f12')
  plate.addColorStop(1, '#242126')
  c.fillStyle = plate
  c.fillRect(0, 335, 784, 177)
  for (let i = 0; i < 15; i++) {
    c.fillStyle = i % 2 ? '#0c111430' : '#4a433720'
    c.fillRect(53 * i, 345, 3, 159)
  }
  c.shadowColor = '#000b'
  c.shadowOffsetY = 5
  c.shadowOffsetX = 2
  c.shadowBlur = 3
  c.fillStyle = '#d08158'
  c.font = 'bold 33px Arial'
  c.fillText('T   H   E', 200, 382)
  for (const x of [31, 271]) c.fillRect(x, 369, 99, 4)
  c.font = '900 112px Arial Black, Arial'
  c.fillText('WORKS', 200, 479, 363)
  c.font = 'bold 35px Arial'
  c.fillText('CRAFT BURGERS & BEER', 574, 429, 364)
  c.font = 'bold 22px Arial'
  c.fillText('E S T .   2 0 0 1', 579, 466, 270)
  c.restore()
  c.fillStyle = '#ad4226'
  c.fillRect(784, 335, 240, 177)
  c.fillStyle = '#f3e0ce'
  c.fillRect(786, 335, 93, 177)
  c.fillStyle = '#ac2e15'
  c.font = 'bold 23px Arial'
  c.fillText('ENCORE', 831, 398, 84)
  c.font = 'italic 26px Georgia, serif'
  c.fillText('Specials', 831, 433, 83)
  c.fillStyle = '#f8e2ca'
  c.font = 'bold 35px Arial'
  c.fillText('$5  BEER', 951, 401, 125)
  c.fillText('$10  APPS', 951, 457, 125)
  for (const [j, lines] of [
    ['Rewards are', 'waiting. Join', 'Be Well today.'],
    ['Save time.', 'Refill online.'],
    ['Rexall', 'Drugstore'],
  ].entries()) {
    const x = j * 576
    c.fillStyle = '#bcded7'
    c.fillRect(x, 512, 576, 216)
    c.fillStyle = '#dacc66'
    c.beginPath()
    c.arc(x + 532, 655, 72, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#164f48'
    c.font = 'bold 49px Arial'
    c.textAlign = 'left'
    for (const [n, line] of lines.entries()) c.fillText(line, x + 24, 584 + 49 * n, 359)
    c.fillStyle = '#138d8a'
    c.fillRect(x + 406, 533, 103, 173)
    c.fillStyle = '#edeed2'
    c.beginPath()
    c.arc(x + 458, 591, 40, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#105455'
    c.font = 'bold 18px Arial'
    c.fillText('Be Well', x + 426, 597, 63)
  }
  c.fillStyle = '#392119'
  c.fillRect(1728, 512, 320, 216)
  c.fillStyle = '#c77942'
  c.font = 'bold 37px Arial'
  c.textAlign = 'center'
  c.fillText('THE WORKS', 1888, 561, 276)
  for (const [j, col] of ['#ca854a', '#a4a44b', '#501c0d', '#fabe51', '#9e3621', '#e6ae68'].entries()) {
    c.fillStyle = col
    c.beginPath()
    c.ellipse(1888, 599 + j * 17, 90, j === 0 ? 31 : 18, 0, 0, Math.PI * 2)
    c.fill()
  }
  frontStreet(c)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

function bay([x, z]: Point, [u, v]: Point) {
  const len = Math.hypot(u - x, v - z),
    a = (u - x) / len,
    b = (v - z) / len
  const angle = Math.atan2(b, a)
  const p = (s: number, y: number, d = 0): Vec => [x + a * s - b * d, y, z + b * s + a * d]
  const box = (
    m: Batch,
    s: number,
    y: number,
    d: number,
    w: number,
    h: number,
    depth: number,
    color: number,
  ) => m.box(...p(s, y, d), w, h, depth, color, 0, angle)
  const pane = (
    m: Batch,
    left: number,
    right: number,
    base: number,
    top: number,
    d: number,
    key: Panel | Interior | number,
    topDepth = d,
  ) => {
    const q1 = p(left, base, d),
      q2 = p(right, base, d),
      q3 = p(right, top, topDepth),
      q4 = p(left, top, topDepth)
    if (typeof key === 'number')
      m.quad(q1, q2, q3, q4, key, 0, (right - left) / 4, (top - base) / 4, left / 4, base / 4)
    else if (key === 'shop' || key === 'aisle' || key === 'cafe' || key === 'dining') {
      const [u, v] = interiors[key]
      const seed = Math.abs(Math.floor((x + left) * 1011)) % 127
      const w = right - left,
        h = top - base
      // Reserve a guard area around each crop. The sign of the horizontal
      // parallax factor follows mirrored panes as the viewer moves.
      const ratio = w / h
      const spanX = Math.min(0.83, 0.76 * ratio)
      const spanY = Math.min(0.87, 0.87 / ratio)
      const flip = seed % 2 === 1 && key !== 'aisle'
      const ax = key === 'aisle' ? 0.5 : 0.07 + seed / 150
      const ay = key === 'shop' || key === 'aisle' ? 0.59 : 0.53
      m.quad(
        q1,
        q2,
        q3,
        q4,
        0xffffff,
        (flip ? -1 : 1) * Math.min(0.19, 0.42 / w),
        (flip ? -1 : 1) * spanX * 0.5,
        spanY * 0.5,
        0.5 * (u + (1 - spanX) * ax + (flip ? spanX : 0)),
        0.5 * (v + (1 - spanY) * ay),
      )
    } else {
      const [px, py, w, h] = panels[key]
      m.quad(
        q1,
        q2,
        q3,
        q4,
        0xffffff,
        0,
        (w - 6) / atlasWidth,
        (h - 6) / atlasHeight,
        (px + 3) / atlasWidth,
        1 - (py + h - 3) / atlasHeight,
      )
    }
  }
  return { len, p, box, pane }
}

// Thin metal pickets: three exposed sides, no hidden rear faces or end caps
// where they meet the horizontal rails.
function picket(
  side: ReturnType<typeof bay>,
  m: Batch,
  x: number,
  d: number,
  y: number,
  h: number,
  rx = 0.013,
) {
  const { p, pane } = side
  pane(m, x - rx, x + rx, y, y + h, d + rx, metal)
  for (const dir of [-1, 1]) {
    const edge = x + dir * rx
    m.quad(
      p(edge, y, d + dir * rx),
      p(edge, y, d - dir * rx),
      p(edge, y + h, d - dir * rx),
      p(edge, y + h, d + dir * rx),
      metal,
    )
  }
}

function basketPairs(m: Batch, labels: Batch) {
  for (const [x, z] of [
    [-16.5, 37.3],
    [-31.3, 58.6],
    [-53.3, 64.5],
    [-62, 70.4],
    [-73.2, 77.5],
  ]) {
    const q = bay([x, z], [x + 0.849, z - 0.528])
    for (const s of [-1, 1]) {
      const u = s * 0.414
      m.rod(q.p(0, 2.964), q.p(u, 2.964), 0.029, 0.029, black, 0, 5)
      m.rod(q.p(u, 2.709), q.p(u, 2.965), 0.127, 0.286, 0x322820, 0, 7)
      m.rod(q.p(u, 2.931), q.p(u, 2.963), 0.291, 0.291, black, 0, 7)
      const [cx, , cz] = q.p(u, 2.95)
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * i) / 3
        const dx = Math.cos(a),
          dz = Math.sin(a)
        const plane = bay(
          [cx - 0.44 * dx - 0.098 * dz, cz - 0.44 * dz + 0.098 * dx],
          [cx + 0.44 * dx - 0.098 * dz, cz + 0.44 * dz + 0.098 * dx],
        )
        plane.pane(labels, 0, 0.88, 2.595, 3.251 + 0.053 * Math.cos(i * 1.69), 0, 'hanging')
      }
    }
  }
}

function storeDoor(w: ReturnType<typeof bay>, m: Batch, labels: Batch, x: number, rx: boolean) {
  const { box, pane, p } = w
  for (const dx of [-1.18, 0, 1.18]) box(m, x + dx, 1.364, 0.181, 0.073, 2.728, 0.094, metal)
  for (const y of [0.078, 2.693]) box(m, x, y, 0.18, 2.47, 0.11, 0.107, metal)
  for (const s of [-1, 1]) {
    const u = x + s * 0.134
    m.rod(p(u, 0.84, 0.334), p(u, 1.543, 0.334), 0.019, 0.019, silver)
    for (const y of [0.89, 1.47]) m.rod(p(u, y, 0.154), p(u, y, 0.334), 0.018, 0.018, silver)
  }
  if (!rx) return
  box(m, x, 3.056, 0.782, 4.72, 0.068, 1.55, 0x365051)
  for (const dx of [-1.87, -0.62, 0.62, 1.87]) box(m, x + dx, 3.006, 0.788, 0.076, 0.099, 1.584, black)
  for (const s of [-1, 1]) {
    const u = x + s * 1.82
    m.rod(p(u, 3.13, 1.48), p(u, 3.83, -0.149), 0.018, 0.018, black)
    box(m, x + s * 1.282, 1.504, 0.227, 0.073, 3.012, 0.241, black)
    box(m, x + s * 1.261, 0.347, 0.226, 0.264, 0.694, 0.259, metal)
    box(m, x + s * 1.24, 1.362, 0.35, 0.193, 0.236, 0.006, 0xd5d0bd)
    box(m, x + s * 1.24, 1.623, 0.35, 0.191, 0.087, 0.006, 0x3a9c96)
  }
  box(m, x, 0.022, 0.456, 2.418, 0.059, 0.871, 0x373638)
  for (let j = 0; j < 7; j++) box(m, x, 0.057, 0.2 + j * 0.096, 2.256, 0.014, 0.026, 0x222224)
  pane(labels, x - 2.017, x + 2.017, 3.092, 4.11, 1.51, 'doors')
}

function pharmacy(m: Batch, glass: Batch, brick: Batch, labels: Batch, light: Batch, rooms: Batch) {
  const street: Point[] = [
    [-41.7, 82.1],
    [-47.2, 66.1],
    [-50, 65.2],
    [-80.8, 85.7],
  ]
  const rng = random(136)
  for (let i = 0; i < 3; i++) {
    const side = bay(street[i], street[i + 1])
    const { box, len, pane } = side
    const corner = i === 1
    const count = [2, 1, 4][i],
      pitch = len / count
    box(m, len / 2, 2.24, 0.034, len + 0.08, 4.48, 0.094, pale)
    box(m, len / 2, 4.573, 0.091, len + 0.24, 0.216, 0.563, 0xf5dfc5)
    if (!corner) {
      box(m, len / 2, 0.284, 0.079, len + 0.038, 0.588, 0.194, black)
      box(m, len / 2, 4.188, 0.129, len + 0.066, 0.711, 0.326, 0xd7c9af)
      for (const y of [3.879, 4.471]) box(m, len / 2, y, 0.291, len + 0.122, 0.064, 0.116, 0xeee1c9)
    }
    for (let j = 0; j < count; j++) {
      const x = (j + 0.5) * pitch
      const r = corner ? pitch / 2 - 0.068 : pitch / 2 - 0.5
      if (corner) {
        pane(rooms, x - r, x + r, 0.012, 3.53, 0.093, 'aisle')
        for (const s of [-1, 1]) {
          box(m, x + s * 0.903, 1.283, 0.287, 0.069, 2.5, 0.078, black)
          box(m, x + s * 1.123, 0.387, 0.303, 0.448, 0.772, 0.133, metal)
          pane(labels, x + s * 1.021 - 0.142, x + s * 1.021 + 0.142, 1.59, 1.976, 0.365, 'refill')
        }
        box(m, x, 2.521, 0.258, 1.907, 0.164, 0.338, black)
        box(m, x, 2.458, 0.421, 0.182, 0.106, 0.11, metal)
      } else if (i === 0 && j === 0) pane(glass, x - r, x + r, 1.26, 3.53, 0.093, 0x211d21)
      else {
        const foot = i === 0 ? 1.26 : 0.696
        pane(rooms, x - r, x, foot, 3.53, 0.093, j % 2 === 0 ? 'shop' : 'aisle')
        pane(rooms, x, x + r, foot, 3.53, 0.093, j % 2 === 0 ? 'aisle' : 'shop')
      }
      if (corner) storeDoor(side, m, labels, x, true)
      else {
        const foot = i === 0 ? 1.26 : 0.721
        box(m, x, foot - 0.059, 0.129, 2 * r, 0.128, 0.192, i === 0 ? pale : 0x44403e)
        if (i === 2) box(m, x, 0.355, 0.135, 2 * r, 0.71, 0.17, metal)
        for (let k = -3; k <= 3; k++)
          box(m, x + (r * k) / 3, (3.596 + foot) / 2, 0.149, 0.054, 3.596 - foot, 0.087, metal)
        for (const y of [0.58, 1.248, 1.983, 2.703, 3.449]) {
          for (const sign of [-1, 1])
            box(m, x + sign * (pitch / 2 - 0.218), y, 0.352, 0.433, 0.011, 0.018, 0xb4a89a)
        }
        box(m, x, 3.556, 0.207, r * 2, 0.588, 0.249, 0x16473f)
        pane(labels, x - r, x + r, 3.271, 3.849, 0.341, 'rexall')
        if (i === 2 && j === 0) pane(labels, x - 1.19, x - 0.19, 1.59, 2.49, 0.217, 'open')
        if (i === 2 && j > 0)
          pane(
            labels,
            x - r + 0.124,
            x - 0.163,
            0.802,
            1.852,
            0.125,
            j === 1 ? 'rewards' : j === 2 ? 'refill' : 'cold',
          )
        for (const s of [-1, 1]) {
          const edge = x + s * (pitch / 2 - 0.217)
          box(m, edge, 2.33, 0.131, 0.427, 4.293, 0.44, pale)
          box(m, edge, 0.234, 0.149, 0.44, 0.47, 0.479, black)
          if (s === 1) {
            box(m, edge + 0.205, 4.18, 0.321, 0.884, 0.72, 0.116, 0xe4d8c5)
            box(m, edge + 0.205, 4.181, 0.387, 0.203, 0.217, 0.018, 0xa29580)
            box(m, edge + 0.205, 4.161, 0.399, 0.182, 0.165, 0.016, 0xbfb098)
            box(m, edge, 2.562, 0.392, 0.154, 0.41, 0.181, metal)
            box(light, edge, 2.41, 0.423, 0.117, 0.046, 0.166, 0xffeaad)
          }
        }
      }
    }
    // The brick podium has three stacked storeys of recessed sash windows.
    const n = [4, 1, 9][i]
    pane(brick, 0, len, 4.67, 17.13, 0.05, 0xe7c9bb)
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) * len) / n,
        r = (len / n) * 0.5 - (corner ? 0.006 : 0.407)
      for (let k = 0; k < 3; k++) {
        const y = 4.72 + 4.01 * k
        const tone = [0x49565e, 0x323f47, 0x3d4854, 0x646361][Math.floor(rng() * 4)]
        pane(glass, x - r, x + r, y, y + 3.91, 0.085, tone)
        if (!corner && rng() > 0.53) {
          const offset = rng() > 0.5 ? r / 3 : -r / 3
          pane(m, x + offset - r * 0.293, x + offset + r * 0.293, y + 1.096, y + 2.823, 0.103, 0x70736d)
        }
        for (const dx of [-r, -r / 3, r / 3, r])
          box(m, x + dx, y + 1.94, 0.138, 0.071, 3.914, 0.083, 0x303135)
        box(m, x, y + 2.93, 0.123, r * 2, 0.094, 0.083, metal)
        const guard = corner || j === 0 ? r : r * 0.348
        box(m, x, y + 0.122, 0.154, r * 2 + 0.067, 0.252, 0.193, 0x303033)
        box(m, x, y + 0.254, 0.153, 2 * r, 0.048, 0.228, 0x52504f)
        box(m, x, y + 3.788, 0.135, 2 * r, 0.253, 0.152, metal)
        for (const dx of [-0.664, 0.664])
          box(m, x + dx * r, y + 0.84, 0.136, r * 0.672, 0.062, 0.163, metal)
        const projection = corner ? 1.02 : 0.294
        for (const yoff of [0.259, 1.206]) box(m, x, y + yoff, projection, 2 * guard, 0.059, 0.074, metal)
        for (let f = -guard; f <= guard; f += 0.116)
          picket(side, m, x + f, projection - 0.011, y + 0.234, 0.983, 0.011)
        if (corner) {
          const slate = 0x313439
          box(m, x, y + 0.087, 0.557, r * 2 + 0.128, 0.237, 1.05, slate)
          box(m, x, y + 0.217, 1.047, r * 2 + 0.136, 0.059, 0.126, 0x53555a)
          box(m, x, y + 3.829, 0.557, r * 2 + 0.131, 0.277, 1.05, slate)
          for (const s of [-1, 1]) {
            box(m, x + s * guard, y + 1.992, 1.038, 0.079, 3.744, 0.079, metal)
            for (const off of [0.253, 1.194])
              box(m, x + s * guard, y + off, 0.602, 0.064, 0.068, 0.891, metal)
            for (let i = 0; i < 7; i++) picket(side, m, x + s * guard, 0.202 + i * 0.114, y + 0.249, 0.946)
          }
        }
      }
    }
    box(m, len / 2, 17.12, 0.135, len + 0.26, 0.164, 0.485, pale)
    if (corner) box(m, len / 2, 16.686, 0.348, len + 0.468, 1.006, 1.055, pale)
  }
}

// The glass penthouses above 63 Front step back from the red brick. The
// coarse building generator applies its heritage texture to a whole tier,
// so clad the exposed sides using the north end of each surveyed contour.
function berczyTerraces(m: Batch, glass: Batch) {
  const rng = random(630)
  const levels: [number, number, number, Point[]][] = [
    [
      17.2,
      20.8,
      1,
      [
        [-35.3, 109],
        [-36.8, 109.4],
        [-37.3, 107.7],
        [-35.8, 107.2],
        [-37.3, 102.4],
        [-38.8, 102.9],
        [-39.3, 101],
        [-37.8, 100.6],
        [-39.3, 95.8],
        [-40.8, 96.3],
        [-41.3, 94.4],
        [-39.8, 94],
        [-41.3, 89.3],
        [-42.6, 89.7],
        [-43, 88.4],
        [-43.8, 88.6],
        [-44.7, 85.6],
        [-46.2, 86.1],
        [-48.6, 78.1],
        [-47.1, 77.6],
        [-48.7, 72.5],
        [-50.1, 73],
        [-51.5, 68.9],
        [-72, 82.6],
      ],
    ],
    [
      20.8,
      29.6,
      3,
      [
        [-35.7, 115.8],
        [-38.8, 105.3],
        [-40.4, 105.8],
        [-42.5, 99.1],
        [-43.8, 94.8],
        [-42.2, 94.3],
        [-43.4, 90.4],
        [-45, 90.9],
        [-45.3, 89.8],
        [-46.7, 90.2],
        [-49.5, 78.6],
        [-51, 79.1],
        [-52.3, 75],
        [-54.4, 76.5],
        [-55.4, 75.2],
        [-69.1, 84.4],
      ],
    ],
    [
      29.6,
      37.3,
      2,
      [
        [-39.82, 114],
        [-49.9, 80.5],
        [-69.3, 93.4],
      ],
    ],
    [
      37.3,
      41.6,
      1,
      [
        [-42.72, 114.89],
        [-51.4, 86.2],
        [-64.8, 95.2],
      ],
    ],
  ]
  for (const [base, top, count, points] of levels) {
    const h = (top - base) / count
    for (let i = 1; i < points.length; i++) {
      const f = bay(points[i - 1], points[i])
      const { box, pane, len } = f
      pane(m, -0.06, len + 0.06, base, top, 0.154, 0xbabcba)
      box(m, len / 2, top - 0.081, 0.372, len + 0.22, 0.171, 0.88, pale)
      if (len < 1.25) continue
      const columns = Math.max(2, Math.round(len / 1.492))
      const w = len / columns
      for (let k = 0; k < count; k++) {
        const y = base + h * k
        for (let j = 0; j < columns; j++) {
          const x = w * j
          const tone = [0x61747d, 0x3f525e, 0x495c69, 0x465057, 0x778084][Math.floor(rng() * 5)]
          pane(glass, x + 0.043, x + w - 0.043, y + 0.167, y + h - 0.222, 0.182, tone)
          if (rng() > 0.75)
            pane(m, x + 0.046, x + w - 0.046, y + 1.21 + rng() * 0.49, y + h - 0.337, 0.192, 0xa7a598)
          if (j % 3 === 0) pane(m, x + w * 0.52, x + w * 0.566, y + 0.192, y + h - 0.211, 0.214, metal)
        }
        for (const off of [0.39, h - 0.624]) pane(m, 0, len, y + off, y + off + 0.068, 0.218, 0x858a89)
        pane(m, 0, len, y + 0.041, y + 0.156, 0.217, metal)
        if (len >= 7 && i !== points.length - 1 && base < 30) {
          const span = Math.min(len - 0.5, 4.15)
          const x = len * 0.5
          box(m, x, y + 0.158, 0.909, span, 0.16, 1.65, 0x9c9c93)
          pane(glass, x - span / 2, x + span / 2, y + 0.24, y + 1.181, 1.728, 0x51616a)
          box(m, x, y + 1.217, 1.727, span, 0.058, 0.059, metal)
          for (let col = -2; col <= 2; col++) picket(f, m, x + col * span * 0.25, 1.74, y + 0.222, 1, 0.021)
        }
      }
    }
  }
  const extension = bay([-28, 128], [-40.4, 87.3])
  extension.pane(m, 0, extension.len, -0.045, 17.2, 0.093, 0x834635)
  for (let j = 0; j < 10; j++) {
    const x = (extension.len * (j + 0.5)) / 10
    extension.pane(glass, x - 1.634, x + 1.634, 0.61, 16.39, 0.122, 0x34414b)
    for (const y of [3.854, 7.856, 11.936, 15.95]) {
      extension.pane(m, x - 1.648, x + 1.648, y - 0.297, y + 0.224, 0.162, metal)
      extension.pane(m, x - 1.638, x + 1.638, y - 1.147, y - 1.084, 0.163, black)
    }
    for (const dx of [-0.61, 0.61]) extension.pane(m, x + dx, x + dx + 0.076, 0.558, 16.494, 0.17, metal)
  }
}

function works(m: Batch, wood: Batch, labels: Batch, light: Batch, rooms: Batch) {
  const corners: Point[] = []
  for (let i = 0; i < worksFootprint.length; i += 2)
    corners.push([worksFootprint[i], worksFootprint[i + 1]])
  for (let i = 0; i < 4; i++) {
    const wall = bay(corners[i], corners[(i + 1) % 4])
    const { p, box, pane, len } = wall
    const facade = i === 0 || i === 3
    const bays = i % 2 === 0 ? 5 : 2
    box(m, len / 2, 2, -0.21, len + 0.06, 4, 0.38, metal)
    box(m, len / 2, 0.15, 0, len, 0.3, 0.24, black)
    box(m, len / 2, 3.67, 0.066, len + 0.16, 1.043, 0.26, 0x26262a)
    box(m, len / 2, 4.151, 0.11, len + 0.26, 0.107, 0.386, 0x433e39)
    for (let j = 0; j < bays; j++) {
      const x = ((j + 0.5) * len) / bays,
        r = (len / bays) * 0.5 - 0.118
      const doorway = i === 3 && j === 1
      const glazed = facade && (i !== 0 || j < 3)
      const aluminum = 0xafa99c
      if (glazed) {
        pane(rooms, x - r, x + r, doorway ? 0.064 : 0.29, 3.186, 0.112, 'dining')
        for (const s of [-1, 1]) box(m, x + s * r, 1.599, 0.141, 0.091, 3.203, 0.175, aluminum)
        box(m, x, 2.57, 0.139, 2 * r, 0.081, 0.11, aluminum)
        if (doorway) storeDoor(wall, m, labels, x, false)
        else {
          for (const s of [-1, 1]) box(m, x + s * r * 0.333, 1.599, 0.149, 0.049, 3.19, 0.13, aluminum)
          if (j === 0)
            for (let k = 0; k < 4; k++)
              box(
                m,
                x + (i === 0 ? 1 : -1) * r * 0.667,
                0.343 + k * 0.546,
                0.167,
                r * 0.676,
                0.058,
                0.128,
                aluminum,
              )
        }
      } else {
        for (let k = -1; k <= 1; k++) {
          const u = x + k * r * 0.688
          box(m, u, 1.946, 0.041, 0.679 * r, 3.87, 0.162, k === 0 ? 0x403e41 : 0x39383d)
          box(m, u + 0.339 * r, 1.954, 0.147, 0.036, 3.876, 0.086, black)
        }
        if (i === 0 && j === 3) {
          box(m, x - r * 0.716, 1.195, 0.172, 1.063, 2.39, 0.068, black)
          box(m, x - r * 0.716, 1.169, 0.215, 0.979, 2.338, 0.021, 0x2a292c)
          box(m, x - r * 0.519, 1.062, 0.27, 0.082, 0.137, 0.126, silver)
        }
      }
      if (glazed) {
        for (let post = 0; post < 19; post++)
          box(m, x - r + ((post + 0.5) * 2 * r) / 19, 4.705, 0.028, 0.022, 1.039, 0.034, black)
        box(m, x, 5.228, 0.026, 2 * r, 0.064, 0.108, black)
      }
      box(m, x - r, 5.38, 0.014, 0.129, 2.43, 0.13, black)
      box(m, x + r, 5.38, 0.014, 0.129, 2.43, 0.13, black)
      if (!glazed) box(m, x, 5.336, 0, 2 * r, 2.391, 0.088, 0x29272a)
    }
    if (facade) {
      const start = i === 0 ? 0.054 : 2.925
      box(m, start + 2.741, 3.627, 0.26, 5.512, 1.134, 0.189, black)
      pane(labels, start, start + 5.48, 3.094, 4.157, 0.361, 'works')
      pane(labels, start + 0.391, start + 4.098, 4.334, 5.17, 0.127, 'bar')
      for (const dx of [0.613, 2.73, 4.856]) {
        const u = start + dx
        m.rod(p(u, 4.127, 0.251), p(u, 4.327, 0.511), 0.026, 0.026, black)
        m.rod(p(u, 4.327, 0.511), p(u, 4.232, 0.683), 0.026, 0.026, black)
        m.rod(p(u, 4.241, 0.683), p(u, 4.161, 0.683), 0.048, 0.118, black, 0, 10)
        light.rod(p(u, 4.161, 0.683), p(u, 4.138, 0.683), 0.093, 0.031, 0xffe8b8)
      }
    }
    for (let j = 0; j < len; j += 0.527) {
      const y = 6.397 - 0.204 * Math.abs(Math.sin(j * 0.75))
      m.rod(
        p(j, y, -0.012),
        p(j + 0.527, 6.397 - 0.204 * Math.abs(Math.sin((j + 0.527) * 0.75)), -0.012),
        0.013,
        0.013,
        black,
        0,
        4,
      )
      light.rod(p(j, y - 0.011, 0.022), p(j, y - 0.104, 0.022), 0.047, 0.019, 0xffce82, 0, 7)
    }
    box(m, len / 2, 6.554, 0, len + 0.686, 0.219, 0.697, black)
    const slope = Math.min(4.285, len / 2)
    m.quad(
      p(-0.31, 6.65, 0.33),
      p(len + 0.31, 6.65, 0.33),
      p(len - slope, 7.499, -4.285),
      p(slope, 7.499, -4.285),
      0x403f3a,
    )
    for (let k = 0; k < 16; k++)
      m.rod(
        p((len * k) / 16, 6.661, 0.321),
        p(slope + ((len - 2 * slope) * k) / 16, 7.514, -4.285),
        0.021,
        0.02,
        0x615852,
        0,
        4,
      )
  }
  m.floor([worksFootprint], 4.14, 0x342b29)
  const front = bay(corners[3], corners[0])
  front.box(m, 5.337, 0.092, 1.082, 0.718, 0.125, 0.464, 0x252527)
  front.box(m, 5.337, 0.608, 1.082, 0.627, 0.927, 0.144, 0xaba387)
  front.pane(labels, 5.052, 5.618, 0.178, 1.049, 1.168, 'burger')
  // Louvered mechanical enclosure and the jog in the duct over the
  // parking-lot return. The foot sits on its own shallow concrete apron.
  const f = front.p
  front.box(m, -0.726, 0.074, -1.625, 1.891, 0.152, 3.408, 0x989282)
  front.box(m, -0.628, 1.503, -1.611, 1.378, 2.792, 2.789, 0x484648)
  front.box(m, -0.628, 2.919, -1.611, 1.464, 0.077, 2.846, black)
  for (let j = 0; j < 8; j++) {
    front.box(m, -0.663, 1.894 + j * 0.061, -0.207, 0.333, 0.045, 0.119, black)
    front.box(m, -1.319, 1.894 + j * 0.061, -1.743, 0.118, 0.045, 0.396, black)
  }
  const duct = [
    f(-0.697, 2.949, -2.43),
    f(-0.697, 3.247, -3.224),
    f(-0.697, 5.637, -6.083),
    f(0.804, 5.637, -6.083),
  ]
  for (let j = 1; j < duct.length; j++) m.rod(duct[j - 1], duct[j], 0.598, 0.598, 0x333234, 0, 14)
  for (let j = 0; j < 7; j++) {
    const d = -3.224 - j * 0.411,
      y = 3.247 + j * 0.344
    m.rod(f(-0.697, y, d), f(-0.697, y + 0.053, d - 0.064), 0.616, 0.616, 0x232327, 0, 14)
  }
  front.box(m, 4.282, 6.417, -10.49, 8.57, 0.053, 21.08, black)
  for (let j = 0; j < 7; j++)
    for (const u of [1.49, 6.98]) {
      const d = -1.651 - j * 2.854
      front.box(wood, u, 5.104, d, 1.357, 0.076, 0.71, 0x96684a)
      front.box(m, u, 4.59, d, 0.101, 1.01, 0.116, metal)
      for (const s of [-1, 1]) {
        front.box(wood, u, 4.704, d + 0.679 * s, 1.342, 0.11, 0.497, 0x68452c)
        front.box(wood, u, 5.019, d + 0.875 * s, 1.342, 0.701, 0.091, 0x805439)
      }
    }
}

/** The first six bays face the historic warehouse at 67-69. The coffee
 * shop in the four-bay corner building wraps around into Church Street. */
function frontShops(m: Batch, glass: Batch, brick: Batch, labels: Batch, light: Batch, rooms: Batch) {
  const corner = moferCorner
  const wall = frontWall
  const { box, pane, p, len } = wall
  const pitch = len / 10
  const blue = 0x39424b,
    ash = 0x6c7476,
    sand = 0xb9a386,
    gilt = 0xe0ba74
  const rng = random(671)
  const width = 6 * pitch
  pane(brick, 0, width, -0.08, 12.3, 0.046, 0xffe0d7)
  pane(brick, width, len, -0.08, 12.3, 0.046, 0xdfe3ee)
  const chamfer = bay([-1.7, 35.6], [-4.3, 35.2])
  chamfer.pane(brick, -0.091, chamfer.len + 0.077, -0.074, 12.31, 0.071, 0xfbd9bf)
  chamfer.box(m, chamfer.len / 2, 4.258, 0.139, chamfer.len + 0.166, 0.657, 0.324, ash)
  chamfer.box(m, chamfer.len / 2, 12.134, 0.174, chamfer.len + 0.271, 0.206, 0.319, blue)
  chamfer.box(m, 1.281, 2.207, 0.145, 0.173, 3.569, 0.216, 0x8e473a)
  const lane = bay([2.588, 53.754], [-2.7, 36.9])
  lane.pane(brick, -0.034, lane.len + 0.055, -0.061, 12.31, 0.092, 0xeacaba)
  for (const x of [3.34, 9.359, 14.139])
    for (const y of [1.429, 5.182, 8.692]) {
      lane.pane(glass, x - 0.576, x + 0.576, y, y + 1.736, 0.132, 0x3b4345)
      lane.pane(m, x - 0.589, x + 0.589, y + 0.803, y + 0.885, 0.147, black)
    }
  for (const [y, h, d, col] of [
    [0.18, 0.36, 0.22, 0x706860],
    [4.31, 0.71, 0.23, ash],
    [3.97, 0.081, 0.337, blue],
    [4.59, 0.101, 0.34, blue],
    [4.7, 0.096, 0.4, ash],
    [11.77, 0.25, 0.28, sand],
    [11.97, 0.22, 0.405, blue],
    [12.21, 0.149, 0.526, ash],
  ]) {
    box(m, width / 2, y, d / 2, width, h, d, col)
  }
  function upper(side: ReturnType<typeof bay>, x: number, heritage: boolean) {
    const { p, pane, box } = side
    const r = heritage ? 0.984 : 0.802
    const jamb = heritage ? 0.081 : 0.048
    for (let row = 0; row < 2; row++) {
      const base = 4.89 + 3.462 * row
      const h = heritage ? 2.617 : 2.093
      const frame = heritage ? 0xd5cdb2 : 0x39332a
      const tint = [0x658094, 0x70838b, 0x828481, 0x887e75, 0x526574][Math.floor(rng() * 5)]
      box(m, x, base + h / 2, 0.074, 2 * r + 0.134, h + 0.14, 0.048, 0x302720)
      pane(glass, x - r, x + r, base, base + h, 0.11, tint)
      if (rng() > 0.52) {
        const lower = base + h * (0.34 + 0.46 * rng())
        pane(m, x - r + 0.046, x + r - 0.046, lower, base + h - 0.04, 0.119, 0x9e988c)
        for (let j = 1; j < 10; j++) {
          const u = x - r + (2 * r * j) / 10
          pane(m, u, u + 0.019, lower, base + h - 0.04, 0.123, 0x797571)
        }
      }
      box(m, x, base - 0.046, 0.139, 2 * r + 0.24, 0.113, 0.294, sand)
      for (const dx of [-r, r]) box(m, x + dx, base + h / 2, 0.146, jamb, h, 0.083, frame)
      if (heritage) {
        box(m, x, base + h / 2, 0.146, 0.055, h, 0.1, frame)
        box(m, x, base + h * 0.56, 0.145, 2 * r, 0.061, 0.087, frame)
        const arch = (a: number, dy: number): Vec =>
          p(x + Math.sin(a) * (r + 0.046), base + h - 0.253 + Math.cos(a) * 0.311 + dy, 0.21)
        for (let j = 0; j < 10; j++) {
          const a = (j / 10 - 0.5) * Math.PI,
            b = a + Math.PI * 0.1
          m.quad(arch(a, 0), arch(b, 0), arch(b, 0.246), arch(a, 0.246), j % 2 ? 0x934a32 : 0x804433)
          m.quad(arch(a, 0.253), arch(b, 0.253), arch(b, 0.281), arch(a, 0.281), sand)
          m.rod(arch(a, -0.023), arch(b, -0.023), 0.026, 0.026, frame, 0, 4)
        }
        const y = base + h
        m.quad(
          p(x - 0.077, y + 0.041, 0.222),
          p(x + 0.077, y + 0.041, 0.222),
          p(x + 0.152, y + 0.381, 0.222),
          p(x - 0.152, y + 0.381, 0.222),
          sand,
        )
        for (const dir of [-1, 1])
          m.rod(p(x, y - 0.241, 0.224), p(x + 0.464 * dir, y + 0.013, 0.22), 0.02, 0.016, frame, 0, 4)
        box(m, x, y - 0.36, 0.192, 0.113, 0.095, 0.106, gilt)
      } else {
        box(m, x, base + h, 0.15, 2 * r + 0.28, 0.235, 0.194, 0x9e583e)
      }
    }
  }
  const point = (u: number, d: number): Point => {
    const [x, , z] = p(u, 0, d)
    return [x, z]
  }
  function blade(u: number, base: number, h: number, key: Panel, reach: number) {
    box(m, u, base + h + 0.079, reach * 0.5, 0.055, 0.057, reach, black)
    box(m, u, base + h, 0.122, 0.154, 0.449, 0.083, black)
    box(m, u, base + h / 2, reach * 0.53, 0.057, h, reach * 0.848, black)
    for (const s of [-1, 1]) {
      const face = bay(point(u, s === 1 ? reach : 0), point(u, s === 1 ? 0 : reach))
      face.pane(labels, 0.055, reach - 0.107, base, base + h, 0.031, key)
    }
  }
  function board(u: number, d: number, key: Panel) {
    const portable = key === 'wildBoard'
    const w = portable ? 0.739 : 0.615,
      h = portable ? 1.264 : 1.06
    const x = portable ? 0.28 : 0.83,
      z = -Math.sqrt(1 - x * x)
    const corner = (s: number) => point(u + (x * s * w) / 2, d + (z * s * w) / 2)
    const frame = portable ? 0xa5a197 : 0x202222
    for (const s of [-1, 1]) {
      const face = bay(corner(-s), corner(s))
      face.pane(m, 0, w, 0.092, h, 0.227, frame, 0.009)
      face.pane(labels, 0.032, w - 0.032, 0.141, h - 0.031, 0.22, key, 0.027)
      for (const x of [0.026, w - 0.026])
        m.rod(face.p(x, 0.014, 0.252), face.p(x, h, 0.018), 0.025, 0.024, frame, 0, 4)
      face.box(m, w / 2, 0.075, 0.186, w + 0.042, 0.077, 0.124, frame)
    }
  }
  function guardRail(side: ReturnType<typeof bay>) {
    const { box, len } = side
    for (const y of [0.171, 0.964]) box(m, len / 2, y, 0, len, 0.055, 0.052, black)
    for (let u = 0.07; u < len; u += 0.129) picket(side, m, u, 0, 0.145, 0.829)
    box(m, 0.014, 0.489, 0, 0.062, 0.967, 0.067, black)
  }
  for (const [l, r] of patios) {
    guardRail(bay(point(l, 1.78), point(r, 1.78)))
    guardRail(bay(point(l, 0.15), point(l, 1.78)))
    guardRail(bay(point(r, 1.78), point(r, 0.15)))
    const u = (l + r) / 2
    box(m, u, 0.393, 1.14, 0.088, 0.789, 0.089, black)
    box(m, u, 0.795, 1.14, 0.65, 0.056, 0.595, 0x7f5539)
    for (const s of [-1, 1]) {
      box(m, u + s * 0.562, 0.423, 1.106, 0.4, 0.057, 0.466, 0x925832)
      box(m, u + s * 0.731, 0.657, 1.106, 0.046, 0.504, 0.468, 0x785030)
      box(m, u + s * 0.562, 0.224, 1.106, 0.055, 0.432, 0.063, black)
    }
  }
  board(signPosition[0], signPosition[1], 'wildBoard')
  board(6.325, 1.441, 'menuBoard')
  board(9.318, 0.466, 'localBoard')
  function entrance(x: number, col: number) {
    for (const dx of [-0.926, 0, 0.926]) box(m, x + dx, 1.436, 0.155, 0.109, 2.892, 0.098, col)
    box(m, x, 0.231, 0.149, 1.827, 0.462, 0.112, col)
    box(m, x, 2.828, 0.171, 1.922, 0.116, 0.103, col)
    for (const s of [-1, 1]) {
      const u = x + s * 0.157
      m.rod(p(u, 0.941, 0.256), p(u, 1.491, 0.256), 0.019, 0.019, gilt)
      for (const y of [0.97, 1.46]) m.rod(p(u, y, 0.158), p(u, y, 0.256), 0.012, 0.012, gilt)
    }
  }
  function flowers(x: number) {
    box(m, x, 0.477, 0.442, 2.4, 0.258, 0.29, black)
    for (const dx of [-1.09, 1.09]) box(m, x + dx, 0.223, 0.449, 0.057, 0.456, 0.125, black)
    for (let i = 0; i < 158; i++) {
      const u = x + (rng() - 0.5) * 2.46,
        y = 0.69 + 0.313 * rng(),
        d = 0.34 + rng() * 0.32
      const h = rng() * 0.112 + 0.083
      const color =
        i < 96 ? [0x354327, 0x545f26, 0x455329][i % 3] : [0xfec7cf, 0xfff5d6, 0xbf2147, 0xe4476a][i % 4]
      const z = d + (i < 96 ? 0 : 0.077)
      m.quad(
        p(u - h / 2, y, z),
        p(u + 0.015, y - h / 2, z + 0.033),
        p(u + h / 2, y, z),
        p(u - 0.019, y + h / 2, z + 0.041),
        color,
      )
    }
  }
  for (let j = 0; j <= 6; j++) {
    const x = j * pitch
    pane(brick, x - 0.268, x + 0.268, 4.753, 11.81, 0.219, 0xebc5b2)
    for (const s of [-1, 1]) {
      const u = x + s * 0.268
      m.quad(
        p(u, 4.74, 0.079 + s * 0.14),
        p(u, 4.74, 0.079 - s * 0.14),
        p(u, 11.83, 0.079 - s * 0.14),
        p(u, 11.83, 0.079 + s * 0.14),
        0x854934,
      )
      for (const [y, depth, w] of [
        [11.451, 0.327, 0.132],
        [11.657, 0.439, 0.168],
        [11.792, 0.493, 0.176],
      ]) {
        box(m, x + s * 0.104, y, depth * 0.41, w, 0.197, depth, blue)
      }
    }
    box(m, x, 0.17, 0.162, 0.739, 0.34, 0.327, 0x87796d)
    box(m, x, 0.401, 0.149, 0.617, 0.135, 0.305, sand)
    for (const [y, h, d] of [
      [4.329, 0.657, 0.14],
      [4.674, 0.112, 0.32],
      [4.78, 0.121, 0.492],
    ]) {
      box(m, x, y, 0.17, 0.751, h, d, ash)
    }
    for (const y of [2.277, 3.007]) box(m, x, y, 0.091, 0.561, 0.065, 0.194, sand)
    if (j === 6) break
    const u = x + pitch / 2,
      r = pitch / 2 - 0.487
    const door = j === 1 || j === 3 || j === 5
    upper(wall, u, true)
    if (j === 1 || j === 3) {
      pane(glass, u - r, u + r, 0.046, 3.899, 0.095, 0x342d29)
      pane(rooms, u - 0.281, u + 0.281, 0.954, 2.447, 0.115, 'dining')
    } else if (j === 5) {
      pane(glass, u - r, u + r, 0.046, 3.899, 0.096, 0x52565b)
      pane(rooms, u - r + 0.265, u + r - 0.331, 0.06, 2.753, 0.119, 'shop')
    } else pane(rooms, u - r, u + r, 0.568, 3.902, 0.09, j >= 4 ? 'shop' : 'dining')
    const color = j === 3 ? blue : 0xded1b6
    for (const s of [-r, r]) box(m, u + s, 2.073, 0.137, 0.117, 3.77, 0.135, color)
    box(m, u, 2.785, 0.153, 2 * r, 0.087, 0.12, color)
    if (j !== 3) box(m, u, 3.333, 0.174, 0.095, 1.112, 0.117, color)
    if (door) entrance(u, j === 1 ? black : blue)
    else box(m, u, 0.53, 0.157, 2.22, 0.146, 0.324, sand)
    box(m, u, 4.287, 0.238, 2.403, 0.354, 0.044, 0x30302d)
    if (j === 0 || j === 2) flowers(u)
    if (j === 1) {
      pane(labels, u - 0.457, u + 0.457, 2.793, 3.71, 0.296, 'tavern')
      for (const dx of [-1.536, 1.536]) {
        box(m, u + dx, 1.727, 0.246, 0.396, 0.597, 0.076, 0x624b29)
        box(m, u + dx, 1.732, 0.291, 0.343, 0.539, 0.018, 0xc1b297)
        for (let i = 0; i < 7; i++)
          box(m, u + dx, 1.878 - 0.056 * i, 0.303, 0.219 + rng() * 0.06, 0.011, 0.012, 0x68584a)
      }
      blade(u - 1.306, 2.037, 1.765, 'tavern', 0.694)
    }
    if (j === 3) {
      pane(labels, u - 0.242, u + 0.242, 2.906, 3.41, 0.314, 'number')
      pane(labels, u - 1.19, u + 1.19, 4.127, 4.46, 0.267, 'local')
      for (const s of [-1, 1]) blade(u + s * 1.226, 2.246, 1.523, 'flag', 0.691)
      pane(labels, u - 0.154, u + 0.154, 1.001, 1.341, 0.261, 'cest')
    }
    if (j === 4 || j === 5) {
      pane(labels, u - 1.19, u + 1.19, 4.119, 4.466, 0.267, j === 4 ? 'wildlife' : 'established')
      if (j === 4) {
        pane(labels, u - 0.588, u + 0.588, 1.012, 2.233, 0.183, 'thrift')
        pane(labels, u - 0.203, u + 0.203, 2.202, 2.713, 0.171, 'openNeon')
        pane(labels, u + 0.21, u + 0.808, 2.894, 3.379, 0.209, 'donate')
      }
      if (j === 5) blade(u + 1.19, 2.539, 0.506, 'wildBlade', 1.025)
    }
  }
  // Four regular warehouse bays over the corner entrance and the
  // shallower lower band on Church. Continue the fascia across the return.
  const west = bay(corner, [1.8, 154.9])
  for (const side of [wall, west]) {
    const { box, pane, p } = side
    const turn = side === west
    const left = turn ? 0 : width
    const length = turn ? 10.12 : side.len - left,
      count = turn ? 3 : 4
    if (turn) pane(brick, 0, length, -0.08, 12.3, 0.046, 0xe5e0e3)
    for (let k = 0; k < count; k++) upper(side, left + ((k + 0.5) * length) / count, false)
    box(m, left + length / 2, 11.951, 0.103, length, 0.244, 0.281, sand)
    box(m, left + length / 2, 12.215, 0.128, length, 0.19, 0.307, 0x4e423b)
    const doors = left + 2.075
    const signStart = turn ? 0 : left + 4.16
    const signEnd = turn ? 7.38 : len
    const along = turn ? 4.783 : signStart + 3.479
    const half = turn ? 2.095 : 3.061
    box(m, (signStart + signEnd) / 2, 3.771, 0.13, signEnd - signStart, 1.088, 0.251, black)
    pane(labels, signStart + 0.091, signEnd - 0.081, 3.274, 4.253, 0.273, 'mofer')
    for (const y of [3.244, 4.294])
      box(m, (signStart + signEnd) / 2, y, 0.275, signEnd - signStart, 0.049, 0.075, metal)
    pane(rooms, along - half, along + half, 0.746, 3.108, 0.095, 'cafe')
    for (let k = -2; k <= 2; k++) box(m, along + (k * half) / 2, 1.925, 0.141, 0.081, 2.365, 0.119, black)
    box(m, along, 0.657, 0.157, 2 * half + 0.16, 0.136, 0.26, 0x433932)
    box(m, along, 2.792, 0.157, 2 * half, 0.111, 0.121, black)
    for (let u = along - half; u <= along + half; u += 0.191) picket(side, m, u, 0.229, 0.725, 0.786)
    box(m, along, 1.53, 0.226, half * 2, 0.062, 0.082, black)
    for (const k of [-1, 0, 1]) {
      const u = along + k * half * 0.623
      m.rod(p(u, 3.157, 0.174), p(u, 2.798, 0.174), 0.009, 0.009, metal, 0, 4)
      m.rod(p(u, 2.847, 0.174), p(u, 2.627, 0.174), 0.039, 0.119, 0x6d482e, 0, 6)
      light.rod(p(u, 2.619, 0.174), p(u, 2.581, 0.174), 0.078, 0.03, 0xffcca1, 0, 6)
    }
    if (!turn) {
      const u = doors
      // The address at 65 sits under a sloped canopy. The coffee shop's
      // street entrance is the separate opening beneath its window band.
      pane(glass, u - 0.704, u + 0.704, 0.26, 2.596, 0.098, 0x474847)
      pane(m, u - 0.381, u + 0.429, 1.261, 1.777, 0.169, 0x28272c)
      pane(m, u - 0.324, u + 0.366, 1.416, 1.509, 0.175, 0x76768e)
      pane(m, u - 0.144, u + 0.212, 1.572, 1.614, 0.182, 0x9d8f7b)
      for (const y of [0.475, 0.794, 1.111, 1.824])
        pane(m, u - 0.592, u + 0.618, y, y + 0.029, 0.123, metal)
      for (const s of [-1, 1]) box(m, u + s * 0.71, 1.384, 0.208, 0.096, 2.422, 0.24, black)
      for (const y of [0.306, 2.423]) box(m, u, y, 0.164, 1.46, 0.069, 0.116, black)
      const arc = (i: number, r: number, d: number) =>
        p(u - Math.cos((i * Math.PI) / 16) * r, 2.591 + Math.sin((i * Math.PI) / 16) * r * 0.79, d)
      for (let j = 0; j < 16; j++) {
        const a = arc(j, 0.71, 0.102),
          b = arc(j + 1, 0.71, 0.102)
        m.quad(a, p(u, 2.59, 0.101), b, b, 0x2b241e)
        m.quad(
          arc(j, 0.71, 0.265),
          arc(j + 1, 0.71, 0.265),
          arc(j + 1, 0.893, 0.265),
          arc(j, 0.893, 0.265),
          j % 2 ? 0x7e4c3a : 0x92573d,
        )
      }
      pane(labels, u - 0.604, u - 0.316, 1.214, 1.473, 0.212, 'door65')
      box(m, u + 0.487, 1.187, 0.227, 0.036, 0.535, 0.057, gilt)
      box(m, u, 0.072, 0.289, 1.711, 0.147, 0.569, 0x5e3125)
      box(m, u, 0.207, 0.158, 1.642, 0.129, 0.371, 0x844536)
      pane(m, left + 0.01, signStart - 0.018, 3.404, 4.306, 1.036, black, 0.083)
      box(m, u, 3.387, 0.56, 4.126, 0.094, 0.972, 0x161717)
      pane(labels, u - 0.806, u + 0.806, 3.338, 3.575, 1.067, 'address')
      light.rod(p(u, 3.333, 0.505), p(u, 3.24, 0.505), 0.19, 0.054, 0xffde97, 0, 8)
      const opening = along - half + 0.566
      for (let j = 0; j < 3; j++)
        box(m, opening, 0.105 + j * 0.192, 0.29 - 0.084 * j, 1.093, 0.194, 0.52 - 0.136 * j, 0x563632)
      pane(labels, along - 1.184, along - 0.438, 0.951, 2.135, 0.271, 'coldBrew')
    } else {
      box(m, 1.362, 1.185, 0.145, 1.251, 0.859, 0.255, metal)
      pane(m, 0.792, 1.923, 0.817, 1.551, 0.279, 0x1b1816)
      pane(glass, 7.963, 9.328, 1.646, 3.468, 0.096, 0x4b4d44)
      pane(m, 7.471, 10.121, -0.026, 1.331, 0.102, 0x827267)
    }
  }
  // Church Street's service side has a grey plinth, a service door,
  // basement lights and interrupted groups of punched brick openings.
  const back = 35.69
  west.pane(brick, 10.12, back, -0.05, 12.3, 0.046, 0xe1dad7)
  west.pane(m, 10.12, back, -0.03, 1.324, 0.093, 0x756a60)
  west.box(m, (10.12 + back) / 2, 12.171, 0.147, back - 10.12, 0.178, 0.394, 0x463f38)
  for (const [j, x] of [13.95, 17.426, 20.796, 23.911, 28.61, 31.471, 33.847].entries()) {
    for (const y of [1.821, 5.006, 8.587]) {
      const r = j < 4 ? 0.743 : 0.617
      west.pane(m, x - r - 0.061, x + r + 0.061, y - 0.06, y + 1.836, 0.076, 0x28231d)
      west.pane(glass, x - r, x + r, y, y + 1.79, 0.09, 0x707981)
      west.pane(m, x - r, x + r, y + 1.543 - rng() * 0.77, y + 1.805, 0.113, 0x8c8b85)
      west.box(m, x, y - 0.013, 0.09, 2 * r + 0.219, 0.077, 0.206, 0x796c5d)
      west.pane(m, x - r, x + r, y + 0.682, y + 0.72, 0.13, metal)
    }
    west.pane(glass, x - 0.493, x + 0.493, 0.141, 1.105, 0.123, 0x405360)
  }
  west.box(m, 15.35, 1.852, 0.158, 2.184, 3.683, 0.28, 0x242421)
  west.pane(m, 14.577, 16.132, 0.153, 2.907, 0.317, 0x111715)
  west.box(m, 15.756, 1.516, 0.421, 0.044, 1.378, 0.073, gilt)
  west.box(m, 15.34, 3.323, 0.385, 2.166, 0.331, 0.497, black)
  for (const u of [10.664, 19.085, 25.556, 34.848]) {
    m.rod(west.p(u, 1.663, 0.237), west.p(u, 12.204, 0.237), 0.086, 0.086, 0x685044, 0, 7)
    m.rod(west.p(u - 0.771, 0.564, 0.312), west.p(u, 1.663, 0.237), 0.086, 0.086, silver, 0, 7)
  }
}

// One view-dependent sample per pane. The displacement is bounded by the
// unused margins in each quadrant, including at glancing angles in stereo.
function shopWindows(texture?: Texture) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: texture ?? null,
    color: texture ? 0xb3afa7 : 0x3b4546,
    roughness: 0.21,
    metalness: 0.19,
  })
  if (!texture) return material
  material.customProgramCacheKey = () => 'street-interiors-v1'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 tile; varying float recess;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n recess=tile.z;')
    shader.fragmentShader =
      'varying float recess;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 shopEye=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
      vec3 shopN=transformNormalByInverseViewMatrix(normalize(vNormal),viewMatrix);
      vec3 shopX=cross(vec3(0.,1.,0.),shopN);
      float facing=max(0.,dot(shopEye,shopN));
      vec2 shopGrid=vMapUv*2.;
      vec2 parallax=vec2(dot(shopEye,shopX)*recess,shopEye.y*.181)/(.56+facing);
      vec2 local=fract(shopGrid);
      vec2 taper=4.*local*(1.-local);
      vec2 at=.5*(floor(shopGrid)+clamp(local-parallax*taper,vec2(.014),vec2(.986)));
      vec3 room=texture2D(map,at).rgb;
      float ambient=shopGrid.y>1.?.155:.37;
      float transmission=.4+.6*smoothstep(.04,.84,facing);
      diffuseColor.rgb*=room*transmission;
      totalEmissiveRadiance=room*transmission*(ambient+.55*smoothstep(.38,1.,room.g));
      `,
      )
  }
  return material
}

type ShopSky = { uSky: { value: Texture }; uDay: { value: number }; uDusk: { value: number } }

function streetGlass(sky?: ShopSky) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.172, metalness: 0.344 })
  if (!sky) return material
  material.customProgramCacheKey = () => 'front-upper-glass-v1'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uRetailSky: sky.uSky, uRetailDay: sky.uDay, uRetailDusk: sky.uDusk })
    shader.fragmentShader =
      'uniform sampler2D uRetailSky; uniform float uRetailDay, uRetailDusk;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
      vec3 n=transformNormalByInverseViewMatrix(normalize(vNormal),viewMatrix);
      vec3 ray=reflect(-eye,n);
      vec2 envUV=vec2(fract(atan(ray.z,ray.x)/6.2831853+.21),.5+asin(clamp(ray.y,-1.,1.))/3.14159265);
      vec3 cloud=textureLod(uRetailSky,envUV,0.).rgb;
      float facing=max(0.,dot(n,eye));
      float fresnel=.205+.5*pow(1.-facing,5.);
      vec3 tint=vec3(.83,.97,1.19)*uRetailDay+vec3(.52,.204,.096)*uRetailDusk;
      outgoingLight+=tint*cloud*fresnel*smoothstep(-.012,.542,ray.y);
      #include <opaque_fragment>
    `,
      )
  }
  return material
}

export function createRetail(texture?: Texture, street?: Texture, sky?: ShopSky) {
  const group = new Group()
  group.name = 'Front and Wellington retail'
  const m = new Batch(),
    glass = new Batch(),
    brick = new Batch(),
    wood = new Batch(),
    labels = new Batch(),
    light = new Batch(),
    rooms = new Batch()
  pharmacy(m, glass, brick, labels, light, rooms)
  berczyTerraces(m, glass)
  works(m, wood, labels, light, rooms)
  frontShops(m, glass, brick, labels, light, rooms)
  basketPairs(m, labels)
  function mapped(b: Batch, material: MeshStandardMaterial) {
    const obj = b.mesh(material, true)
    const uv = []
    for (let i = 0; i < b.tiles.length; i += 3) uv.push(b.tiles[i], b.tiles[i + 1])
    obj.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    group.add(obj)
  }
  const graphics = displays()
  mapped(rooms, shopWindows(texture))
  mapped(
    labels,
    new MeshStandardMaterial({
      map: graphics,
      vertexColors: true,
      emissiveMap: graphics,
      emissive: 0x98806d,
      alphaTest: 0.48,
      roughness: 0.47,
    }),
  )
  mapped(brick, brickSurface(street))
  group.add(
    m.mesh(
      weathered(new MeshStandardMaterial({ vertexColors: true, roughness: 0.572, metalness: 0.12 }), 0.39),
      true,
    ),
    glass.mesh(streetGlass(sky)),
    wood.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 0.728 }), true),
    light.mesh(
      new MeshStandardMaterial({ vertexColors: true, emissive: 0xffc982, emissiveIntensity: 1.66 }),
    ),
  )
  return group
}
