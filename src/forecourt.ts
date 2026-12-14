import * as T from 'three'
import { context2D } from './dom.ts'
import { frame, type Local } from './kerb.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'
import { contactShadow, motorcar, plate } from './transit.ts'

// The August views show a temporary food concession on the apron and
// a Parkview Simcoe bus loading along the north kerb. Local +u is east.
const concession = { x: -1009.4, z: 739, angle: -0.279 }
const bus = { x: -1007.4, z: 752.03, angle: -0.303 }
const cars = [
  { x: -990.6, z: 721.69, angle: -1.84, color: 0x96332b, wagon: false },
  { x: -987.45, z: 720.81, angle: -1.84, color: 0xe1dfd7, wagon: true },
  { x: -975.06, z: 717.37, angle: -1.84, color: 0x30373d, wagon: true },
]
const barrier = { x: -982.6, z: 730.4, angle: -0.284 }
const ink = 0x202124,
  chrome = 0xb5b6b7,
  red = 0xb9212c,
  yellow = 0xd77d0b
function outline({ x, z, angle }: typeof bus, w: number, d: number) {
  const p = frame(x, z, angle)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].flatMap(([u, v]) => {
    const [a, , b] = p(u * w * 0.5, 0, v * d * 0.5)
    return [a, b]
  })
}

export const forecourtObstacles = [
  outline(concession, 7.07, 2.55),
  outline(bus, 10.7, 2.44),
  ...cars.map((car) => outline(car, 4.65, 1.89)),
  outline(barrier, 13.4, 0.54),
]

// One local atlas for the picnic checks, pastry board and painted lettering.
// Only the opaque geometry goes into the offline illumination bake.
function paintwork() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = context2D(c)
  g.fillStyle = '#b62231'
  g.fillRect(0, 0, 1024, 1024)
  for (const [y, h, color] of [
    [54, 65, '#ee9521'],
    [155, 7, '#f4d6b1'],
    [171, 4, '#f6eacc'],
    [241, 54, '#f4a626'],
    [327, 8, '#ecd4bc'],
    [344, 4, '#efd0a2'],
  ] as const) {
    g.fillStyle = color
    g.fillRect(0, y, c.width, h)
  }
  g.save()
  g.beginPath()
  for (const x of [34, 225, 656, 856]) {
    g.rect(x, 0, 77, 400)
    g.rect(x + 91, 0, 7, 400)
    g.rect(x + 108, 0, 6, 400)
  }
  g.clip()
  g.lineWidth = 5
  g.strokeStyle = '#fbe4b4'
  for (let x = -444; x < 1024; x += 12) {
    g.beginPath()
    g.moveTo(x, 400)
    g.lineTo(x + 345, 0)
    g.stroke()
  }
  g.restore()
  g.fillStyle = '#9d1e2e'
  g.fillRect(0, 400, 1024, 200)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  const label = (words: string, font: string, x: number, y: number, width: number, color: string) => {
    g.font = font
    g.fillStyle = color
    g.fillText(words, x, y, width)
  }
  const title = 'BEAVERTAILS'
  g.font = 'bold 149px Georgia,serif'
  g.lineWidth = 20
  g.strokeStyle = '#eb3a35'
  g.strokeText(title, 512, 509, 951)
  g.lineWidth = 11
  g.strokeStyle = '#341f1c'
  g.strokeText(title, 512, 505, 951)
  g.fillStyle = '#fff3cd'
  g.fillText(title, 512, 500, 951)
  g.fillStyle = '#d77d0b'
  g.fillRect(0, 600, 800, 260)
  label('PARKVIEW SIMCOE', '900 79px Arial', 398, 658, 716, '#1e1611')
  label('SCHOOL BUS', '900 104px Arial', 399, 789, 724, '#1c1611')
  g.fillStyle = '#bb2628'
  g.fillRect(0, 860, 800, 164)
  label('STOP', 'bold 145px Arial', 399, 949, 709, '#fff5dc')
  g.fillStyle = '#ead9b3'
  g.fillRect(800, 600, 224, 424)
  label('BEAVERTAILS', '900 29px Georgia', 912, 629, 196, '#9e2021')
  const menu = ['The Classic', 'Avalanche', 'Bananarama', 'Triple Trip']
  for (const [i, name] of menu.entries()) {
    const y = 688 + 89 * i
    g.save()
    g.translate(857, y)
    g.rotate(-0.54)
    g.beginPath()
    g.ellipse(0, 0, 40, 21, 0, 0, Math.PI * 2)
    g.fillStyle = '#b26326'
    g.fill()
    g.lineWidth = 6
    g.strokeStyle = '#e5a950'
    g.stroke()
    g.strokeStyle = ['#eabe78', '#fff1cf', '#eccc87', '#603220'][i]
    g.lineWidth = 3.2
    g.beginPath()
    for (let n = -3; n <= 3; n++) g.lineTo(9 * n, n % 2 === 0 ? 15 : -15)
    g.stroke()
    g.restore()
    label(name, 'bold 19px Georgia', 958, y - 8, 107, '#441e12')
    g.fillStyle = '#996a47'
    for (let n = 0; n < 3; n++) g.fillRect(912, y + 8 + n * 5, 91 - n * 16, 2)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

type Rect = [number, number, number, number]
const header: Rect = [2, 402, 1020, 196]
function art(b: Batch, [x, y, w, h]: Rect, ll: Vec, lr: Vec, ur: Vec, ul: Vec) {
  b.quad(ll, lr, ur, ul, 0xffffff, 0, w / 1024, h / 1024, x / 1024, 1 - (y + h) / 1024)
}

function wheel(b: Batch, p: Local, u: number, y: number, side: number, d: number, r: number) {
  const at = (distance: number) => p(u, y, side * (d + distance * r))
  b.rod(at(-0.569), at(-0.026), r * 0.94, r, 0x191a1b, S.plain, 16)
  b.rod(at(-0.026), at(0.023), r, r * 0.916, 0x242322, S.plain, 16)
  const disc = (distance: number, radius: number, colour: number, finish: number = S.plain) => {
    plate(b, p, side, u, y, d + distance * r, r * radius, colour, finish, 16)
  }
  disc(0.023, 0.916, 0x191b1d)
  disc(0.038, 0.615, 0x393837)
  disc(0.048, 0.54, chrome, S.metal)
  disc(0.064, 0.5, r > 0.4 ? 0x212426 : 0x646262)
  disc(0.081, 0.223, r > 0.4 ? 0x151614 : chrome)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 0.25
    plate(
      b,
      p,
      side,
      u + r * 0.334 * Math.cos(a),
      y + r * 0.334 * Math.sin(a),
      d + r * 0.081,
      r * 0.064,
      r > 0.4 ? 0xac5123 : ink,
      S.plain,
      6,
    )
  }
}

function trailer(b: Batch, artwork: Batch) {
  const { x, z, angle } = concession
  const p = frame(x, z, angle)
  const box = (u: number, y: number, d: number, w: number, h: number, depth: number, color: number) =>
    b.box(...p(u, y, d), w, h, depth, color, S.metal, angle)
  box(0, 0.485, 0, 6.78, 0.125, 2.32, ink)
  contactShadow(b, (u, y, d) => p(u * 1.54, y - 0.025, d * 1.31), true, true)
  const profile = [
    [0.54, 3.434, 1.18],
    [0.71, 3.511, 1.239],
    [2.19, 3.506, 1.234],
    [2.497, 3.46, 1.218],
    [2.751, 3.323, 1.127],
    [2.921, 3.139, 0.939],
    [3.011, 2.92, 0.713],
  ]
  for (let i = 1; i < profile.length; i++) {
    const [y, u, d] = profile[i - 1],
      [h, v, e] = profile[i]
    const rect: Rect = [2, 400 - (h - 0.54) * 158, 1020, (h - y) * 158]
    for (const s of [-1, 1]) {
      const front: [Vec, Vec, Vec, Vec] = [
        p(-u * s, y, d * s),
        p(u * s, y, d * s),
        p(v * s, h, e * s),
        p(-v * s, h, e * s),
      ]
      const end: [Vec, Vec, Vec, Vec] = [
        p(u * s, y, d * s),
        p(u * s, y, -d * s),
        p(v * s, h, -e * s),
        p(v * s, h, e * s),
      ]
      for (const [a, c, f, g] of [front, end]) {
        b.quad(a, c, f, g, red, S.car)
        const offset: Vec = [
          a === front[0] ? -Math.sin(angle) * s : Math.cos(angle) * s,
          0,
          a === front[0] ? Math.cos(angle) * s : Math.sin(angle) * s,
        ]
        const lift = ([x, y, z]: Vec): Vec => [x + offset[0] * 0.009, y, z + offset[2] * 0.009]
        art(
          artwork,
          a === front[0] ? rect : [600, rect[1], 395, rect[3]],
          lift(a),
          lift(c),
          lift(f),
          lift(g),
        )
      }
    }
  }
  box(0, 3.013, 0, 5.85, 0.031, 1.43, red)
  for (const s of [-1, 1]) {
    for (const u of [-0.645, 0.125]) wheel(b, p, u, 0.342, s, 1.27, 0.36)
    box(-0.26, 0.75, s * 1.262, 1.68, 0.07, 0.22, 0x4b4342)
    for (const u of [-2.924, 2.937]) {
      b.rod(p(u, 0, s * 0.943), p(u, 0.5, s * 0.943), 0.045, 0.048, chrome, S.metal, 6)
      box(u, 0.002, s * 0.943, 0.206, 0.043, 0.157, ink)
    }
    b.rod(p(3.17, 0.437, s * 0.838), p(4.503, 0.435, 0), 0.062, 0.067, 0x464647, S.metal, 5)
  }
  b.rod(p(4.398, 0), p(4.398, 0.669), 0.039, 0.044, chrome, S.metal, 6)
  box(4.504, 0.424, 0, 0.288, 0.109, 0.161, ink)
  for (const [lo, hi, r, q] of [
    [3, 3.22, 0.212, 0.232],
    [3.22, 3.264, 0.332, 0.334],
    [3.264, 3.45, 0.289, 0.351],
    [3.45, 3.48, 0.385, 0.384],
    [3.48, 3.51, 0.385, 0],
  ]) {
    b.rod(p(2.066, lo, -0.138), p(2.066, hi, -0.138), r, q, chrome, S.metal, 14)
  }
  const panel = (u: number, y: number, d: number, w: number, h: number, rect: Rect) => {
    art(
      artwork,
      rect,
      p(u - w / 2, y - h / 2, d),
      p(u + w / 2, y - h / 2, d),
      p(u + w / 2, y + h / 2, d),
      p(u - w / 2, y + h / 2, d),
    )
  }
  box(0.041, 3.105, 0.92, 4.19, 0.724, 0.107, red)
  panel(0.041, 3.105, 0.979, 4.18, 0.719, header)
  box(0.055, 1.782, 1.261, 3.37, 1.25, 0.08, chrome)
  box(0.055, 1.783, 1.307, 3.284, 1.148, 0.03, 0x312626)
  for (let k = -5; k <= 5; k++) box(0.055 + k * 0.265, 1.91, 1.362, 0.022, 0.775, 0.03, 0x5a4741)
  panel(0.055, 1.808, 1.399, 3.209, 1.057, [215, 37, 575, 353])
  panel(0.055, 1.855, 1.408, 1.89, 0.39, header)
  box(0.055, 1.092, 1.403, 3.522, 0.093, 0.394, chrome)
  for (const k of [-1, 1])
    b.rod(
      p(0.055 + k * 1.45, 0.808, 1.25),
      p(0.055 + k * 1.45, 1.075, 1.562),
      0.022,
      0.021,
      chrome,
      S.metal,
      5,
    )
  box(-2.354, 1.793, 1.272, 0.989, 1.817, 0.07, ink)
  panel(-2.354, 1.793, 1.314, 0.917, 1.749, [803, 603, 218, 418])
  art(
    artwork,
    header,
    p(3.537, 1.716, 0.893),
    p(3.537, 1.716, -0.893),
    p(3.537, 2.043, -0.893),
    p(3.537, 2.043, 0.893),
  )
}

function schoolBus(b: Batch, a: Batch) {
  const { x, z, angle } = bus
  const p = frame(x, z, angle)
  const panel = (
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    depth: number,
    color: number,
    k: number = S.metal,
  ) => b.box(...p(u, y, d), w, h, depth, color, k, angle)
  contactShadow(b, (u, y, d) => p(u * 2.31, y - 0.12, d * 1.33), true)
  panel(0.45, 0.65, 0, 9.67, 0.646, 2.132, ink)
  panel(0.72, 1.606, 0, 9.174, 1.7, 2.368, yellow, S.car)
  panel(0.716, 2.15, 0, 9.219, 0.917, 2.391, 0x293537, S.darkGlass)
  panel(0.721, 2.694, 0, 9.225, 0.254, 2.418, yellow, S.car)
  panel(0.721, 2.856, 0, 9.192, 0.157, 2.27, yellow, S.car)
  panel(0.721, 2.955, 0, 9.182, 0.073, 1.905, yellow, S.car)
  // Bonnet, recessed radiator, beams and inset right-side folding doors.
  panel(-4.428, 1.009, 0, 1.636, 0.662, 2.203, yellow, S.car)
  panel(-4.448, 1.33, 0, 1.585, 0.196, 1.251, 0x424448, S.car)
  b.quad(
    p(-5.237, 1.427, -0.617),
    p(-5.237, 1.427, 0.617),
    p(-3.681, 1.686, 0.695),
    p(-3.681, 1.686, -0.695),
    0x484941,
    S.car,
  )
  panel(-5.271, 1.051, 0, 0.122, 0.749, 1.27, 0x151718, S.plain)
  for (let i = -8; i <= 8; i++) panel(-5.337, 1.069, i * 0.069, 0.012, 0.635, 0.015, 0x363a39, S.plain)
  panel(-5.22, 0.526, 0, 0.234, 0.31, 2.32, ink, S.plain)
  panel(-5.346, 0.54, 0.749, 0.022, 0.177, 0.336, 0xddd6c7)
  panel(-5.34, 1.338, 0, 0.034, 0.088, 0.129, 0xc49444)
  panel(-3.954, 2.591, 0, 0.113, 0.063, 2.36, ink, S.plain)
  panel(5.239, 0.496, 0, 0.204, 0.289, 2.433, ink)
  panel(-3.175, 1.14, -1.194, 1.014, 1.68, 0.037, ink)
  for (const v of [-3.398, -2.936]) panel(v, 1.491, -1.224, 0.391, 1.471, 0.03, 0x333d40, S.darkGlass)
  for (const s of [-1, 1]) {
    for (const u of [-4.112, 3.239]) {
      wheel(b, p, u, 0.39, s, 1.222, 0.51)
      const arch = (i: number, r: number) =>
        p(u + s * r * Math.cos((Math.PI * i) / 10), 0.39 + r * Math.sin((Math.PI * i) / 10), s * 1.206)
      for (let i = 0; i < 10; i++) {
        b.quad(arch(i, 0.059), arch(i, 0.581), arch(i + 1, 0.581), arch(i + 1, 0.059), 0x151718)
        b.quad(arch(i, 0.581), arch(i, 0.633), arch(i + 1, 0.633), arch(i + 1, 0.581), yellow, S.car)
      }
    }
    for (const [u, w] of [
      [-1.592, 3.971],
      [1.429, 2.029],
      [4.554, 1.451],
    ])
      panel(u, 0.589, s * 1.139, w, 0.47, 0.098, yellow, S.car)
    for (const [u, w] of [
      [-1.598, 3.879],
      [1.434, 1.917],
      [4.556, 1.36],
    ])
      panel(u, 0.7, s * 1.192, w, 0.043, 0.013, ink)
    for (const h of [1.01, 1.374, 1.695])
      panel(s > 0 ? 0.773 : 1.321, h, s * 1.193, s > 0 ? 9.081 : 7.956, 0.081, 0.048, ink)
    panel(1.285, 2.142, s * 1.2, 8.031, 0.018, 0.015, chrome)
    for (let i = 0; i < 12; i++)
      panel(-2.745 + i * 0.725, 2.129, s * 1.203, 0.064, 0.833, 0.032, yellow, S.car)
    panel(-3.752, 2.125, s * 1.179, 0.123, 1.014, 0.089, yellow, S.car)
    panel(5.231, 2.176, s * 1.177, 0.179, 0.974, 0.084, yellow, S.car)
    panel(-5.25, 1.068, s * 0.875, 0.069, 0.239, 0.412, 0x494b49)
    panel(-5.291, 1.112, s * 0.879, 0.032, 0.106, 0.354, 0xd3d3c9, S.metal)
    panel(-5.291, 1.009, s * 0.907, 0.035, 0.057, 0.274, 0xd8740a, S.plain)
    b.rod(p(-5.036, 1.34, s * 1.047), p(-4.912, 1.667, s * 1.18), 0.021, 0.018, ink, S.plain, 6)
    panel(-4.912, 1.67, s * 1.18, 0.086, 0.105, 0.172, ink, S.plain)
    b.rod(p(-3.925, 1.715, s * 0.897), p(-3.925, 1.823, s * 0.43), 0.011, 0.012, ink, S.plain, 5)
    b.rod(p(-3.925, 1.817, s * 0.806), p(-3.925, 1.829, s * 0.112), 0.016, 0.017, ink, S.plain, 5)
    b.rod(p(-5.19, 1.357, s * 0.64), p(-3.882, 1.666, s * 0.695), 0.018, 0.014, ink, S.plain, 6)
    b.rod(p(-3.488, 1.706, s * 1.181), p(-3.659, 1.611, s * 1.451), 0.027, 0.025, ink, S.metal, 5)
    b.rod(p(-3.659, 1.611, s * 1.451), p(-3.826, 2.252, s * 1.469), 0.023, 0.026, ink, S.metal, 5)
    panel(-3.826, 2.143, s * 1.457, 0.127, 0.346, 0.188, ink)
    panel(-3.756, 2.143, s * 1.457, 0.014, 0.325, 0.16, 0x7b8586, S.darkGlass)
    for (const q of [-1, 1]) {
      const end = q > 0 ? 5.344 : -3.91
      panel(end, 2.733, s * 0.872, 0.075, 0.293, 0.598, ink)
      for (const d of [0.73, 0.991])
        b.rod(
          p(end + 0.042 * q, 2.746, d * s),
          p(end + 0.109 * q, 2.746, d * s),
          0.101,
          0.039,
          d > 0.8 ? 0x922325 : 0xe67612,
          S.signal,
          9,
        )
    }
    for (const y of [1.261, 1.008, 0.763])
      b.rod(
        p(5.305, y, s * 0.925),
        p(5.361, y, s * 0.925),
        0.087,
        0.033,
        y > 1.15 ? 0xb94524 : 0x9c2530,
        S.signal,
        9,
      )
    const l = -0.88 - s * 1.091,
      r = -0.88 + s * 1.091
    art(
      a,
      [5, 604, 783, 105],
      p(l, 1.406, s * 1.219),
      p(r, 1.406, s * 1.219),
      p(r, 1.666, s * 1.219),
      p(l, 1.666, s * 1.219),
    )
  }
  panel(-3.918, 2.122, 0, 0.027, 0.931, 0.037, ink)
  panel(5.318, 1.628, 0, 0.056, 1.921, 0.933, ink)
  panel(5.358, 2.105, 0, 0.024, 0.789, 0.806, 0x293537, S.darkGlass)
  panel(5.358, 1.173, 0, 0.022, 0.861, 0.814, yellow, S.car)
  panel(5.374, 1.14, 0, 0.021, 0.481, 0.641, 0x273537, S.darkGlass)
  panel(5.33, 1.54, 0.668, 0.07, 0.143, 0.385, 0xdbd6bd)
  for (const s of [-1, 1]) {
    const end = s > 0 ? 5.401 : -3.967
    art(
      a,
      [5, 716, 783, 137],
      p(end, 2.637, s * 0.59),
      p(end, 2.637, -s * 0.59),
      p(end, 2.867, -s * 0.59),
      p(end, 2.867, s * 0.59),
    )
  }
  panel(-2.704, 1.523, 1.248, 0.463, 0.192, 0.046, ink)
  for (const [d, r, c] of [
    [1.263, 0.252, 0xe4e4d9],
    [1.279, 0.227, red],
  ])
    b.rod(p(-2.455, 1.488, d), p(-2.455, 1.488, d + 0.009), r, 0.001, c, S.metal, 8)
  art(
    a,
    [6, 863, 783, 157],
    p(-2.644, 1.424, 1.303),
    p(-2.266, 1.424, 1.303),
    p(-2.266, 1.549, 1.303),
    p(-2.644, 1.549, 1.303),
  )
}

function drive(b: Batch) {
  b.floor(
    [[-1093, 745, -1075, 772, -1035, 751, -1016.6, 746, -916.4, 716.5, -935, 650, -1084, 655]],
    -0.019,
    0xd2ccbf,
    S.concrete,
    4.05,
  )
  b.floor(
    [[-994, 729, -990.1, 731.4, -967, 724.8, -942, 717.9, -933, 715, -948, 672, -1001, 687]],
    -0.012,
    0xc2c1bb,
    S.asphalt,
    5.4,
  )
  const pavement = frame(-990.6, 721.69, -0.271)
  for (let i = -1; i < 12; i++) {
    const [ax, , az] = pavement(i * 3.22 + 1.61, 0, -6.1),
      [bx, , bz] = pavement(i * 3.22 + 1.61, 0, 2.65)
    b.strip(ax, az, bx, bz, 0.089, -0.007, 0xd4ad4b, S.paint)
  }
  for (const car of cars) {
    const start = b.coords.length
    motorcar(b, car, true)
    // The raised drive is 108 mm above the road.
    for (let i = start + 1; i < b.coords.length; i += 3) b.coords[i] += 0.108
  }
  const { x, z, angle } = barrier
  const p = frame(x, z, angle)
  for (let j = -2; j <= 2; j++) {
    const u = j * 2.69
    b.box(...p(u, 0.147), 2.65, 0.33, 0.555, 0xb4afa0, S.concrete, angle)
    b.box(...p(u, 0.554), 2.65, 0.458, 0.218, 0xbab8b1, S.concrete, angle)
    for (const s of [-1, 1]) {
      b.quad(
        p(u - 1.325 * s, 0.303, 0.275 * s),
        p(u + 1.325 * s, 0.303, 0.275 * s),
        p(u + 1.325 * s, 0.533, 0.104 * s),
        p(u - 1.325 * s, 0.533, 0.104 * s),
        0xcfcbc1,
        S.concrete,
      )
      b.box(...p(u, 0.628, 0.114 * s), 0.146, 0.144, 0.017, 0xe19d30, S.paint, angle)
      b.rod(p(u + s * 1.203, 0.781), p(u + s * 1.203, 1.61), 0.027, 0.027, ink, S.metal, 6)
    }
    b.rod(p(u - 1.32, 1.603), p(u + 1.32, 1.603), 0.027, 0.027, ink, S.metal, 6)
    for (let i = -7; i <= 7; i++)
      b.rod(p(u + i * 0.15, 0.782), p(u + i * 0.15, 1.595), 0.011, 0.011, 0x454849, S.metal, 4)
  }
}

export function createForecourt(material: T.Material) {
  const group = new T.Group()
  const b = new Batch(),
    a = new Batch()
  group.name = 'Bremner forecourt'
  drive(b)
  trailer(b, a)
  schoolBus(b, a)
  const solid = b.mesh(material, true)
  solid.name = 'Service road, food trailer and school bus'
  group.add(solid)
  const signs = a.mesh(new T.MeshStandardMaterial({ map: paintwork(), roughness: 0.61 }))
  signs.name = 'Concession wrap, menu and vehicle lettering'
  signs.userData.bake = false
  const uv = []
  for (let i = 0; i < a.tiles.length; i += 3) uv.push(a.tiles[i], a.tiles[i + 1])
  signs.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  group.add(signs)
  return group
}
