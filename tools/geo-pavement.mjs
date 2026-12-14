// Run node tools/geo-pavement.mjs to rebuild the original pavement stamps.
// Shapes are generated at a common 512-unit scale. The last pass erodes
// their edges and adds aggregate at several scales before WebP compression.
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

let seed = 8125565
function rnd() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const pick = (a) => a[Math.floor(rnd() * a.length)]
const f = (x) => Number(x.toFixed(2))
const sections = Array.from({ length: 16 }, () => [])
let tile = 0
const add = (s) => sections[tile].push(s)
const group = (x, z, rotation, scale = 1) =>
  add(`<g transform="translate(${f(x)},${f(z)}) rotate(${f(rotation)}) scale(${f(scale)})">`)
const end = () => add('</g>')
function dot(x, y, rx, ry, color, alpha = 1) {
  add(
    `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="#${color}" opacity="${f(alpha)}"/>`,
  )
}
function box(x, y, w, h, r, color, alpha = 1) {
  add(
    `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(r)}" fill="#${color}" opacity="${f(alpha)}"/>`,
  )
}
const points = (r) => r.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')
function solid(r, color, alpha = 1) {
  add(`<polygon points="${points(r)}" fill="#${color}" opacity="${f(alpha)}"/>`)
}
function line(r, width, color, alpha = 1) {
  add(
    `<polyline points="${points(r)}" stroke="#${color}" stroke-width="${f(width)}" opacity="${f(alpha)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  )
}
function rough(a, b, grain, steps = 5) {
  let path = [a, b]
  for (let i = 0; i < steps; i++) {
    const next = [path[0]]
    for (let j = 1; j < path.length; j++) {
      const [x, y] = path[j - 1],
        [u, v] = path[j]
      const offset = (rnd() - 0.5) * grain
      next.push([(x + u) / 2 + (v - y) * offset, (y + v) / 2 + (x - u) * offset], path[j])
    }
    path = next
  }
  return path
}
function crack(a, b, width, grain = 0.34, depth = 2) {
  const path = rough(a, b, grain, width > 1.9 ? 6 : 4)
  line(path, width * 3.3, '301f13', 0.17)
  line(
    path.map(([x, y]) => [x + 0.9, y + 1]),
    width * 1.4,
    'b1a79a',
    0.43,
  )
  line(path, width, '221e19', 0.94)
  for (let i = 1; i < path.length; i++)
    if (rnd() < 0.31) line([path[i - 1], path[i]], width * (1 + rnd() * 1.9), '332f2b', 0.56)
  if (depth) {
    const branch = path[Math.round((0.24 + rnd() * 0.53) * path.length)]
    const run = Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.31
    crack(
      branch,
      [branch[0] + run * (rnd() - 0.5), branch[1] + run * (rnd() < 0.5 ? 1 : -1)],
      width * 0.64,
      0.47,
      depth - 1,
    )
  }
}

// Silty gutter, chipped curb edge and fine gravel.
add('<rect width="512" height="512" fill="url(#kerb)"/>')
for (let j = 0; j < 19; j++) {
  const x = rnd() * 512,
    y = 25 + rnd() * 180
  line(rough([x - 38, y], [x + 12, y + rnd() * 17], 0.23), 4 + rnd() * 19, '211c18', rnd() * 0.26)
}
for (let i = 0; i < 730; i++) {
  const x = 512 * rnd(),
    y = 30 + 396 * rnd() ** 3,
    r = 0.32 + rnd() ** 2 * 2.2
  dot(x, y, r, 4.7 * r, pick(['181516', '27221a', '574637', '816c50', 'a3967e']), rnd() * 0.68)
}

tile = 1
// Soft, broken longitudinal tyre polishing with several bands of tread.
for (let i = 0; i < 46; i++) {
  const y = 103 + rnd() * 300
  const stop = rnd() * 155
  line(rough([stop, y], [511 - rnd() * 150, y], 0.006), 1.5 + rnd() * 22, '141313', 0.026 + rnd() * 0.074)
}
for (const y of [147, 205, 302, 359]) line(rough([0, y], [512, y + 18], 0.022), 8, '56504b', 0.127)
for (let i = 0; i < 33; i++) {
  const x = 16 + i * 14.4
  line(
    [
      [x, 132],
      [x + 6, 181],
    ],
    8,
    '201c1b',
    rnd() * 0.13,
  )
  line(
    [
      [x, 371],
      [x + 6, 322],
    ],
    8,
    '201c1b',
    rnd() * 0.14,
  )
}

tile = 2
crack([26, 324], [495, 135], 2.25, 0.32, 4)
crack([233, 262], [126, 446], 1.36, 0.44, 2)

tile = 3
// Local fatigue cracks. Adjacent cells share a boundary, so no crossings
// extend beyond the damaged section.
const nodes = Array.from({ length: 6 }, (_, i) =>
  Array.from({ length: 7 }, (_, j) => [46 + j * 68 + (rnd() - 0.5) * 48, 47 + i * 81 + (rnd() - 0.5) * 52]),
)
for (let i = 0; i < 6; i++)
  for (let j = 0; j < 7; j++) {
    if (Math.hypot(i - 2.5, j - 3) > 2.86) continue
    const a = nodes[i][j]
    if (i > 0 && rnd() > 0.12) crack(a, nodes[i - 1][j], rnd() * 2.08 + 0.79, 0.36, 0)
    if (j > 0 && rnd() > 0.15) crack(a, nodes[i][j - 1], rnd() * 1.9 + 0.83, 0.36, 0)
    if (i > 0 && j > 0 && rnd() > 0.76) crack(a, nodes[i - 1][j - 1], 1.1, 0.41, 0)
  }

tile = 4
const border = [
  [47, 53],
  [465, 41],
  [470, 439],
  [451, 466],
  [51, 472],
  [47, 53],
]
const outline = border.slice(1).flatMap((q, i) => rough(border[i], q, 0.018, 6))
solid(outline, '2e2e30', 0.39)
line(outline, 13, '1a1511', 0.23)
line(outline, 3.6, '1d1915', 0.82)
for (let i = 0; i < 260; i++) {
  const [x, y] = pick(outline)
  dot(
    x + (rnd() - 0.5) * 13,
    y + (rnd() - 0.5) * 11,
    rnd() * 3,
    rnd() * 4,
    pick(['292823', '4d4133', '7f776c']),
    0.63,
  )
}
crack([33, 242], [126, 254], 2, 0.51, 1)

tile = 5
const sealed = rough([4, 263], [509, 216], 0.16, 6)
line(sealed, 26, '38332c', 0.32)
line(sealed, 13, '181614', 0.71)
line(sealed, 3, '151418', 0.57)
for (let i = 1; i < sealed.length; i++)
  if (rnd() < 0.54) line([sealed[i - 1], sealed[i]], rnd() * 13 + 5, '292729', 0.48)
crack(sealed[41], [371, 391], 2.1, 0.39, 1)

tile = 6
// Faded utility locate paint. Short oversprayed strokes are intentionally
// incomplete to read as a mark on the road rather than a sign.
for (const r of [
  [
    [55, 228],
    [207, 223],
  ],
  [
    [284, 214],
    [451, 219],
  ],
  [
    [134, 175],
    [72, 228],
    [139, 267],
  ],
  [
    [341, 158],
    [345, 275],
  ],
  [
    [245, 294],
    [233, 337],
    [241, 367],
  ],
]) {
  line(r, 24, 'df6b3e', 0.19)
  line(r, 12, 'f36947', 0.74)
  line(r, 5, 'f47859', 0.57)
  for (let k = 0; k < 162; k++) {
    const j = Math.floor(rnd() * (r.length - 1)),
      t = rnd()
    dot(
      r[j][0] * t + r[j + 1][0] * (1 - t) + (rnd() - 0.5) * 32,
      r[j][1] * t + r[j + 1][1] * (1 - t) + (rnd() - 0.5) * 31,
      1.3,
      1.3,
      'ed6940',
      0.65,
    )
  }
}

tile = 7
// Gum, old coffee drops and rain-washed salt blooms.
for (let i = 0; i < 70; i++) {
  const x = 30 + rnd() * 452,
    y = 35 + rnd() * 441,
    r = 0.86 + rnd() ** 4 * 6.8
  const color = pick(['322d27', 'e8dfce', '171616', '3b2f22', '524131'])
  dot(x, y, r, r * (0.58 + rnd() * 0.72), color, 0.33 + rnd() * 0.52)
  for (let k = 0; k < 6; k++)
    dot(x + (rnd() - 0.5) * r * 2, y + (rnd() - 0.5) * r * 2, r * 0.31, r * 0.21, color, 0.49)
}
for (let i = 0; i < 19; i++)
  dot(166 + rnd() * 122, 195 + rnd() * 140, 4 + rnd() * 69, 4 + rnd() * 54, '593f28', 0.071)

tile = 8
// A cycle-safe curb inlet, with oxidized casting, bolts, slotted openings
// and worn rims. Approximate construction reference Toronto T-610.020-1.
box(19, 25, 474, 472, 13, '100e0a', 0.54)
box(26, 29, 460, 452, 9, '25211d')
box(35, 35, 442, 441, 8, '776c5b')
box(37, 39, 437, 436, 7, '413e38')
box(52, 56, 408, 405, 7, '171515')
box(60, 62, 392, 391, 8, '837766')
box(61, 66, 390, 387, 5, '4a4741')
for (let j = 0; j < 8; j++)
  for (let i = 0; i < 3; i++) {
    const x = 90 + 47 * j,
      y = 132 + 123 * i
    group(x, y, i % 2 === 1 ? 9 : -9)
    box(-13, -49, 26, 101, 12, '81796b')
    box(-13, -51, 26, 99, 12, '151316')
    box(-8, -43, 16, 85, 6, '0c0b0a')
    end()
  }
for (const x of [44, 468])
  for (const y of [49, 464]) {
    dot(x, y, 9, 9, '211d18')
    dot(x - 1, y - 1, 6, 6, '95846e')
    dot(x, y, 5, 5, '5b5249')
  }

tile = 9
// Circular maintenance cover and checkerboard embossing.
for (const [r, colour] of [
  [235, '302d29'],
  [227, '12110f'],
  [218, '6d675c'],
  [210, '413a33'],
  [199, '29231d'],
  [192, '81786b'],
  [183, '47413a'],
  [170, '5c5348'],
  [166, '443f3b'],
])
  dot(256, 256, r, r, colour)
group(256, 256, 31)
for (let j = -8; j <= 8; j++)
  for (let i = -8; i <= 8; i++) {
    const x = i * 19,
      y = j * 19
    if (Math.hypot(x, y) > 156 || Math.hypot(x, y) < 47) continue
    group(x, y, (i + j) % 2 === 0 ? 0 : 90)
    box(-4, -6, 9, 16, 3, '221e19')
    box(-4, -8, 8, 13, 2, '776f65')
    box(-3, -6, 7, 12, 2, '5a554c')
    end()
  }
end()
dot(256, 256, 44, 44, '716758')
dot(256, 256, 40, 40, '312f2a')
dot(256, 256, 35, 35, '5b5147')
for (const dx of [-183, 183]) dot(256 + dx, 256, 7, 15, '161515')
box(232, 235, 48, 9, 2, '2d2923')
box(251, 235, 10, 45, 1, '2d2923')

tile = 10
function leaf(x, y, s) {
  const c = pick(['b6752c', '9c5927', 'cf9435', '8c7231', '805a31', '915134', 'be8126'])
  group(x, y, rnd() * 360, s)
  const shape = [
    [0, -65],
    [10, -39],
    [23, -49],
    [15, -12],
    [34, -28],
    [37, -17],
    [56, -21],
    [48, -5],
    [61, 0],
    [28, 20],
    [35, 30],
    [3, 25],
    [-21, 32],
    [-22, 22],
    [-51, 11],
    [-42, 4],
    [-57, -14],
    [-35, -12],
    [-34, -23],
    [-15, -12],
    [-23, -48],
    [-10, -41],
  ]
  solid(
    shape.map(([x, y]) => [x + 5, y + 7]),
    '1d140e',
    0.54,
  )
  solid(shape, c, 0.98)
  solid(
    [
      [0, -62],
      [9, -26],
      [4, -3],
      [27, 18],
      [3, 24],
      [-6, 12],
      [-24, -9],
      [-4, -1],
    ],
    '5a391b',
    0.38,
  )
  line(
    [
      [1, 53],
      [3, 20],
      [0, -53],
    ],
    2.3,
    '654124',
  )
  for (const side of [-1, 1])
    line(
      [
        [1, 18],
        [side * 41, -10],
      ],
      1.3,
      'efb357',
      0.91,
    )
  end()
}
for (let i = 0; i < 26; i++) leaf(45 + rnd() * 417, 141 + rnd() ** 2 * 219, 0.18 + rnd() * 0.37)
for (let i = 0; i < 83; i++)
  dot(
    27 + rnd() * 448,
    94 + rnd() * 310,
    1 + rnd() * 5,
    1 + rnd() * 6,
    pick(['c38736', '503221', '392519']),
    0.78,
  )

tile = 11
leaf(251, 231, 2.87)

tile = 12
// A crumpled receipt.
group(258, 256, 18)
const paper = [
  [-75, -165],
  [0, -135],
  [74, -166],
  [81, -32],
  [62, 11],
  [81, 103],
  [65, 146],
  [-61, 158],
  [-85, 118],
  [-77, 15],
  [-63, -12],
]
solid(
  paper.map(([x, y]) => [x + 8, y + 10]),
  '251f18',
  0.54,
)
solid(paper, 'ded6c1')
solid(
  [
    [0, -135],
    [74, -166],
    [81, -32],
    [62, 11],
    [81, 103],
    [25, 87],
  ],
  'a09b8c',
)
solid(
  [
    [-85, 118],
    [-77, 15],
    [-63, -12],
    [60, 11],
    [-22, 13],
  ],
  'a19a8a',
)
for (let j = 0; j < 17; j++)
  line(
    [
      [-53, -109 + j * 13],
      [rnd() * 83 - 18, -106 + j * 13],
    ],
    2.8,
    '56544e',
    0.72,
  )
for (let j = -10; j < 11; j++) box(j * 4, 102, rnd() * 2 + 1, 26, 0, '514d49')
end()

tile = 13
for (let i = 0; i < 42; i++)
  dot(166 + rnd() * 174, 170 + rnd() * 182, rnd() * 87 + 12, rnd() * 63 + 15, '1e1b1a', 0.041)
for (let i = 0; i < 71; i++) {
  const x = 73 + rnd() * 352,
    y = 62 + rnd() * 374,
    r = rnd() ** 3 * 14
  dot(x, y, r, r * 0.76, '231b10', rnd() * 0.35 + 0.27)
}

tile = 14
// Accumulated grit at the base of a post.
for (let i = 0; i < 18; i++)
  dot(209 + rnd() * 91, 210 + rnd() * 90, 49 + rnd() * 109, 61 + rnd() * 121, '201815', 0.062)
for (let i = 0; i < 230; i++) {
  const a = rnd() * Math.PI * 2,
    r = 55 + rnd() ** 2 * 171
  dot(
    256 + r * Math.cos(a),
    256 + r * Math.sin(a),
    rnd() * 5,
    rnd() * 5,
    pick(['161311', '685850', '936839']),
    0.7,
  )
}

tile = 15
for (let i = 0; i < 17; i++) {
  const u = 53 + rnd() * 417,
    v = 136 + rnd() * 196
  line(
    rough([u, v], [u + rnd() * 31, v + rnd() * 25], 0.29, 3),
    rnd() * 2 + 1.3,
    pick(['6d4f2d', '2c241a', '58402a']),
    0.75,
  )
}
for (let i = 0; i < 320; i++) {
  dot(
    42 + rnd() * 421,
    95 + rnd() * 302,
    rnd() * 3 + 1,
    rnd() * 5 + 1,
    pick(['b9a982', '2a2621', '53473d', '7a6a5b', 'b9a88c']),
    0.84,
  )
}

const size = 512
const stamps = []
for (const [index, elements] of sections.entries()) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs>
    <linearGradient id="kerb" x1="0" x2="0" y1="0" y2="1">
    <stop stop-color="#221c16" stop-opacity=".82"/>
    <stop offset=".12" stop-color="#312a23" stop-opacity=".55"/>
    <stop offset=".43" stop-color="#362e25" stop-opacity=".29"/>
    <stop offset="1" stop-color="#413d38" stop-opacity="0"/>
    </linearGradient></defs>${elements.join('')}</svg>`
  const pixels = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
  const noise = Array.from({ length: 4096 }, () => rnd() - 0.5)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const coarse = noise[(y >> 3) * 64 + (x >> 3)]
      const grain = (rnd() - 0.5) * 52 + coarse * 14
      const edge = Math.min(1, x / 24, (511 - x) / 24, y / 19, (511 - y) / 19)
      const fade = index === 0 ? Math.min(1, x / 5, (511 - x) / 5, (511 - y) / 8) : edge
      if (!pixels[i + 3]) continue
      const hardware = index === 8 || index === 9
      const age = hardware
        ? 1
        : index === 6
          ? rnd() ** 0.5
          : Math.min(1, 0.68 + rnd() * 0.48 + coarse * 0.18)
      pixels[i + 3] = Math.round(pixels[i + 3] * age * fade)
      for (let c = 0; c < 3; c++) pixels[i + c] = Math.min(255, Math.max(0, pixels[i + c] + grain))
    }
  stamps.push({
    input: pixels,
    raw: { width: size, height: size, channels: 4 },
    left: (index % 4) * size,
    top: Math.floor(index / 4) * size,
  })
}
const texture = await sharp({
  create: { width: size * 4, height: size * 4, channels: 4, background: '#00000000' },
})
  .composite(stamps)
  .webp({ quality: 88, alphaQuality: 85, effort: 5 })
  .toBuffer()
await writeFile(new URL('../public/textures/pavement.webp', import.meta.url), texture)
console.log('Baked 16 pavement decals', texture.length, 'bytes')
