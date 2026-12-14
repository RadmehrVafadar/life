import * as T from 'three'
import { context2D } from './dom.ts'
import { random } from './geo.ts'

// Six coordinated outfits. The palette is chosen separately per pedestrian,
// so a coat, a bag and trousers can each vary on the same silhouette.
export const looks = ['Blazer', 'Daypack', 'Trench', 'Oxford', 'Puffer', 'Cardigan']
export const joints = {
  body: 0,
  head: 1,
  leftShoulder: 2,
  leftElbow: 3,
  rightShoulder: 4,
  rightElbow: 5,
  leftHip: 6,
  leftKnee: 7,
  leftShoe: 8,
  rightHip: 9,
  rightKnee: 10,
  rightShoe: 11,
  leftHand: 12,
  rightHand: 13,
  carry: 14,
}
const [skin, hair, coat, pants, shoe, bag, accent, white, dark] = [0, 1, 2, 3, 4, 5, 6, 7, 8]
const [solid, lapels, jeans, strands, trainers, quilt, canvas, shirt, face] = [0, 1, 2, 3, 4, 5, 6, 7, 8]

// Paint neutral modulation and occlusion into a shared 4x4 sheet once. UVs
// wrap around the actual 3D profiles, with their seam at the back. No paths,
// images, fonts or textures are downloaded by the pedestrian system.
export function wardrobe() {
  if (typeof document === 'undefined') return null
  const sheet = document.createElement('canvas')
  const n = 256
  sheet.width = sheet.height = n * 4
  const c = context2D(sheet)
  const rng = random(23063)
  c.fillStyle = 'white'
  c.fillRect(0, 0, n * 4, n * 4)
  function tile(index: number, draw: () => void) {
    c.save()
    c.translate((index % 4) * n, Math.floor(index / 4) * n)
    c.beginPath()
    c.rect(0, 0, n, n)
    c.clip()
    draw()
    c.restore()
  }
  function stroke(ink: string, w: number, ...points: number[]) {
    c.lineWidth = w
    c.strokeStyle = ink
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.stroke()
  }
  function oval(ink: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = ink
    c.beginPath()
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    c.fill()
  }
  function blur(ink: string, x: number, y: number, w: number, h: number) {
    c.save()
    c.translate(x, y)
    c.scale(w, h)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, ink)
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  // The last two rows contain portraits. A face is chosen per person, and is
  // retained as the mesh switches detail levels or moves to another pose row.
  for (let id = 0; id < 8; id++)
    tile(face + id, () => {
      const seed = random(22217 + 1601 * id)
      const smile = [1, 3.8, 0.4, 3.4, 2.5, 4.6, 1.3, 1.7][id]
      const inner = 14.4 + seed() * 2
      const width = 6.9 + seed() * 1.6
      const lip = 11 + seed() * 3
      const iris = ['#60513a', '#5e432b', '#4d3630', '#586764'][id % 4]
      const mouth = 142 + seed() * 3
      c.lineCap = 'round'
      blur('#79392991', 128, 189, 61, 35)
      blur('#63241460', 128, 155, 12, 4)
      blur('#773a316b', 128, 122, 12, 6)
      blur('#c07d5a7e', 128, 133, 3, 7)
      blur('#873f3873', 128, mouth, lip * 1.4, 6)
      if (id === 0 || id === 1 || id === 2) {
        // Beard shadow follows the jaw and thins over the cheeks.
        for (let i = 0; i < 1800; i++) {
          const x = seed() * 92 - 46,
            y = seed() * 60 + 115
          if (y < 153 - 0.018 * x * x && !(Math.abs(x) < 13 && y > 132 && y < 139)) continue
          oval(id === 0 ? '#422e264f' : '#543c3328', 128 + x, y, 0.39, seed() * 0.8 + 0.6)
        }
      }
      if (id === 5 || id === 7)
        for (let i = 0; i < 90; i++)
          oval('#a7624375', 93 + seed() * 70, 101 + seed() * 16, 0.31 + seed() * 0.6, 0.71)
      for (const side of [-1, 1]) {
        const x = 128 + side * inner
        const y = 91 + seed() * 1.2
        const arch = seed() * 2.2 + 2,
          lid = seed() * 1.4 + 4.4
        blur('#6c3928c6', x, y - 3, 18, 15)
        blur('#ad4d304d', x + side * 8, 119, 22, 20)
        blur('#88523973', x - side * 8, 108, 5, 15)
        blur('#643e3094', x, y + 5, 13, 6)
        oval('#3e2018be', 128 + side * 5, 121.5, 2.4, 1.27)
        c.save()
        c.translate(x, y)
        c.scale(side, 1)
        c.fillStyle = id % 3 ? '#4b332ced' : '#70564add'
        c.beginPath()
        c.moveTo(-10, -11)
        c.quadraticCurveTo(5, -15 - arch, 14, -10)
        c.quadraticCurveTo(5, -12 - arch, -9, -7.7 - (id % 2))
        c.closePath()
        c.fill()
        for (let i = 0; i < 10; i++)
          stroke('#4b332c92', 0.67, -10 + i, -9 - i * 0.39, -8 + i, -12.2 - i * 0.37)
        c.beginPath()
        c.moveTo(-width, 1)
        c.quadraticCurveTo(-1, -lid - 1, width, -1.2)
        c.quadraticCurveTo(1, 4.9, -width, 1)
        c.fillStyle = '#fff8ef'
        c.fill()
        c.save()
        c.clip()
        oval(iris, 0, -0.6, 3.55, 3.7)
        oval('#201712', 0, -0.6, 2, 2.5)
        oval('#ffffff', -side * 1.3, -1.2, 0.85, 0.8)
        c.restore()
        c.strokeStyle = '#402823'
        c.lineWidth = 1.42 + (id % 2) * 0.43
        c.beginPath()
        c.moveTo(-width, 1)
        c.quadraticCurveTo(-1, -lid - 1, width + 0.6, -1.3)
        c.stroke()
        c.strokeStyle = '#8a57458f'
        c.lineWidth = 1
        c.beginPath()
        c.moveTo(-width + 1, -2.7)
        c.quadraticCurveTo(-1, -lid - 4, width, -3)
        c.stroke()
        c.restore()
        const lift = smile * (side > 0 ? 0.77 : 1)
        const corner = 128 + side * lip
        blur('#7e412ea3', corner, mouth - lift, 3.4, 4)
        c.fillStyle = id > 3 ? '#b24648d9' : '#ae5952c7'
        c.beginPath()
        c.moveTo(128, mouth - 2.8)
        c.bezierCurveTo(128 + side * 4, mouth - 5.2, 128 + side * 6, mouth - 1, corner, mouth - lift)
        c.quadraticCurveTo(128 + side * 8, mouth + 4.7, 128, mouth + 4.1)
        c.fill()
        c.strokeStyle = '#552b28e8'
        c.lineWidth = 1.8
        c.beginPath()
        c.moveTo(128, mouth + 0.5)
        c.quadraticCurveTo(128 + side * 8, mouth, corner, mouth - lift)
        c.stroke()
      }
      if (smile > 3.5) oval('#fce7dcaf', 128, mouth - 0.66, 7, 1.08)
      blur('#ffe8dc93', 128, mouth + 2.7, 6, 1.43)
    })
  tile(strands, () => {
    c.fillStyle = '#e9e1db'
    c.fillRect(0, 0, n, n)
    for (let i = 0; i < 430; i++) {
      const x = 256 * rng(),
        d = (rng() - 0.5) * 22,
        r = (rng() - 0.5) * 21
      c.lineWidth = 0.45 + 2.34 * rng()
      c.strokeStyle = i % 4 ? '#4e393226' : '#fffceea6'
      c.beginPath()
      c.moveTo(x, 0)
      c.bezierCurveTo(x + r, 65, x + d, 143, x + r + d, 264)
      c.stroke()
    }
  })
  for (const index of [lapels, jeans, quilt, canvas, shirt, trainers])
    tile(index, () => {
      c.fillStyle = '#e3e0dc'
      c.fillRect(0, 0, n, n)
      for (let i = 0; i < 55; i++) {
        const x = rng() * 256,
          y = rng() * 256
        const w = 21 + rng() * 40,
          k = rng() * 21 - 10
        stroke('#382a2828', 1 + rng() * 4, x - w * 0.38, y - k, x, y + 2, x + w * 0.62, y + k)
        stroke('#ffffff83', 1 + rng() * 3, x - w * 0.35, y - k - 3, x, y - 2, x + w * 0.52, y + k - 3)
      }
      for (const y of [245, 250]) stroke('#493b355f', 1.4, 0, y, 256, y)
      if (index === quilt) {
        for (let y = 27; y < 255; y += 29) {
          const g = c.createLinearGradient(0, y - 14, 0, y + 8)
          g.addColorStop(0, '#ffffff21')
          g.addColorStop(0.61, '#473b3766')
          g.addColorStop(0.71, '#594f4aba')
          g.addColorStop(1, '#ffffff1f')
          c.fillStyle = g
          c.fillRect(0, y - 14, 256, 22)
        }
      }
      if (index === lapels || index === shirt || index === quilt) {
        stroke('#39343375', 1.75, 128, 6, 128, 250)
        stroke('#fff3eab0', 1, 130, 8, 130, 251)
        for (let j = 72; j < 235; j += 31) oval('#35282699', 126, j, 1.63, 2.32)
        for (const side of [-1, 1]) {
          stroke('#493b3680', 3, 128 + 17 * side, 171, 128 + 36 * side, 157)
          stroke('#f9faedd0', 2, 128 + 17 * side, 174, 128 + 36 * side, 160)
          if (index === lapels) stroke('#3e36334c', 1.8, 128, 65, 128 + side * 14, 24, 128 + side * 9, 4)
          if (index === shirt) {
            stroke('#3e36335b', 1.6, 135, 79, 137, 102, 155, 101, 156, 79, 135, 79)
            stroke('#fffce7be', 1.1, 135, 80, 156, 80)
          }
        }
      }
      if (index === jeans || index === canvas) {
        for (const x of [59, 62, 194, 197]) stroke('#3d393796', 2, x, 0, x, 256)
        for (let y = 0; y < 256; y += 6) stroke('#f4d9b082', 1.55, 62, y, 62, y + 2)
        for (let i = 0; i < 9; i++) blur('#362f2c50', 256 * rng(), 212 + rng() * 30, 58, 4)
      }
      if (index === trainers)
        for (let y = 46; y < 139; y += 17) {
          stroke('#271f1d99', 6, 107, y, 149, y + 13)
          stroke('#fff5de', 4, 107, y, 149, y + 13, 107, y + 17)
        }
      if (index === canvas) {
        stroke('#312d2db0', 4, 0, 141, 35, 136, 48, 150, 48, 230, 0, 232)
        stroke('#312d2db0', 4, 256, 141, 221, 136, 208, 150, 208, 230, 256, 232)
        stroke('#4a494690', 3, 0, 87, 48, 78, 74, 92, 182, 92, 208, 78, 256, 87)
      }
    })
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// y, half-width, half-depth, forward position, shading, vertical slope,
// lateral centre. The frame of each profile is local to one moving joint.
type Ring = [number, number, number, number?, number?, number?, number?]
type Spot = [number, number, number]
const { body, head, carry } = joints
export function bodyMesh(style: number, close: boolean) {
  const pos: number[] = [],
    uv: number[] = [],
    normal: number[] = [],
    rig: number[] = [],
    color: number[] = [],
    indices: number[] = []
  function vertex(
    p: Spot,
    n: Spot,
    joint: number,
    tint: number,
    shade: number,
    tile: number,
    u: number,
    v: number,
  ) {
    const size = Math.hypot(...n) || 1
    pos.push(...p)
    normal.push(n[0] / size, n[1] / size, n[2] / size)
    color.push(shade, shade, shade)
    rig.push(joint, tint)
    uv.push(((tile % 4) + 0.018 + u * 0.964) / 4, 1 - (Math.floor(tile / 4) + 0.018 + v * 0.964) / 4)
  }
  function cloth(
    joint: number,
    tint: number,
    tile: number,
    count: number,
    rings: Ring[],
    cap: boolean | 'top' | 'bottom' = true,
  ) {
    const start = pos.length / 3
    const lower = rings[0][0],
      upper = rings[rings.length - 1][0]
    for (let k = 0; k < rings.length; k++) {
      const [y, w, d, z = 0, shade = 1, slope = 0, x = 0] = rings[k]
      const a = rings[Math.max(0, k - 1)],
        b = rings[Math.min(rings.length - 1, k + 1)]
      for (let j = 0; j <= count; j++) {
        const phi = (j / count - 0.5) * Math.PI * 2
        // Concentrate samples across the face where a nose is only 30 mm wide.
        const portrait = tile === face && close
        const angle = portrait ? phi - 0.57 * Math.sin(phi) : phi
        const s = Math.sin(angle),
          c = Math.cos(angle)
        const nx = s / w,
          nz = c / d
        const dy = b[0] - a[0] + c * ((b[5] ?? 0) - (a[5] ?? 0))
        const ny =
          -(
            nx * (s * (b[1] - a[1]) + (b[6] ?? 0) - (a[6] ?? 0)) +
            nz * (c * (b[2] - a[2]) + (b[3] ?? 0) - (a[3] ?? 0))
          ) / Math.max(0.02, dy)
        const X = x + s * w,
          Y = y + c * slope
        let relief = 0,
          dx = 0,
          dyFace = 0
        if (portrait && c > 0) {
          // A continuous surface keeps the profile and its lighting connected.
          // Differentiate each bump for the normal, including the eyelid hollow.
          const bump = (cx: number, cy: number, sx: number, sy: number, h: number) => {
            const u = (X - cx) / sx,
              v = (Y - cy) / sy
            const value = h * Math.exp(-u * u - v * v)
            relief += value
            dx += (2 * u * value) / sx
            dyFace += (2 * v * value) / sy
          }
          bump(0, 0.152, 0.013, 0.011, 0.019)
          bump(0, 0.171, 0.011, 0.023, 0.011)
          bump(0, 0.125, 0.023, 0.006, 0.0028)
          bump(0, 0.104, 0.026, 0.01, 0.003)
          for (const side of [-1, 1]) {
            bump(side * 0.012, 0.146, 0.007, 0.005, 0.006)
            bump(side * 0.032, 0.181, 0.021, 0.011, -0.005)
            bump(side * 0.043, 0.158, 0.018, 0.015, 0.004)
            bump(side * 0.03, 0.196, 0.023, 0.009, 0.003)
          }
        }
        vertex(
          [X, Y, z + c * d + relief],
          [nx + dx * nz, ny + dyFace * nz, nz],
          joint,
          tint,
          shade,
          tile,
          angle / (Math.PI * 2) + 0.5,
          (upper - y) / (upper - lower),
        )
        if (j && k) {
          const m = start + k * (count + 1) + j
          indices.push(m - count - 2, m - count - 1, m, m - count - 2, m, m - 1)
        }
      }
    }
    if (cap) {
      const end = start + (rings.length - 1) * (count + 1)
      for (let i = 1; i < count - 1; i++) {
        if (cap !== 'top') indices.push(start, start + i + 1, start + i)
        if (cap !== 'bottom') indices.push(end, end + i, end + i + 1)
      }
    }
  }
  function panel(joint: number, tint: number, points: Spot[], shade = 1) {
    const index = pos.length / 3
    for (const p of points) vertex(p, [0, 0, 1], joint, tint, shade, solid, 0.5, 0.5)
    for (let i = 2; i < points.length; i++) indices.push(index, index + i - 1, index + i)
  }
  const long = style === 2 || style === 5
  const heavy = style === 4,
    slim = style === 3 || style === 5
  const hem = long ? -0.265 : style === 3 ? -0.027 : -0.095,
    bust = heavy ? 0.227 : slim ? 0.183 : 0.202
  const width = heavy ? 0.212 : slim ? 0.165 : 0.186
  const shell = heavy ? quilt : style === 3 ? shirt : lapels
  cloth(
    body,
    coat,
    shell,
    close ? 10 : 6,
    close
      ? [
          [hem, width + 0.024, 0.168, -0.005, 0.62],
          [hem + 0.028, width + 0.025, 0.169, -0.004, 0.95],
          [0.028, width + 0.018, 0.157, -0.005, 0.79],
          [0.117, width * 0.92, 0.131, 0, 1.04],
          [0.155, width * 0.93, 0.129, 0, 0.84],
          [0.288, bust * 0.94, 0.143, 0.011, 1.07],
          [0.387, bust, 0.138, 0.009, 1.08],
          [0.448, bust + 0.014, 0.108, 0.007, 0.99],
          [0.499, 0.127, 0.097, 0.009, 0.85],
          [0.513, 0.086, 0.083, 0.015, 0.59],
        ]
      : [
          [hem, width + 0.02, 0.158, -0.004, 0.68],
          [0.15, width * 0.94, 0.136, 0, 0.91],
          [0.422, bust + 0.024, 0.134, 0.01, 1.11],
          [0.51, 0.095, 0.086, 0.013, 0.74],
        ],
    'top',
  )
  if (style === 0)
    panel(body, accent, [
      [-0.053, 0.491, 0.107],
      [0, 0.325, 0.157],
      [0.053, 0.491, 0.107],
    ])
  if (close) {
    if (style === 0 || style === 3 || style === 5)
      for (const side of [-1, 1]) {
        const pts: Spot[] = [
          [side * 0.025, style === 0 ? 0.371 : 0.43, style === 0 ? 0.153 : 0.13],
          [side * 0.091, 0.457, 0.103],
          [side * 0.058, 0.503, 0.096],
          [side * 0.011, 0.479, 0.124],
        ]
        panel(body, coat, side < 0 ? pts.reverse() : pts, 1.16)
      }
    if (style === 0)
      panel(body, bag, [
        [-0.012, 0.477, 0.122],
        [-0.014, 0.349, 0.155],
        [0, 0.334, 0.158],
        [0.014, 0.349, 0.155],
        [0.012, 0.477, 0.122],
      ])
    if (heavy || style === 2)
      cloth(body, accent, quilt, 10, [
        [0.448, 0.12, 0.121, 0.016, 0.64],
        [0.487, 0.126, 0.13, 0.011, 1.09],
        [0.543, 0.099, 0.11, 0.023, 0.86],
      ])
    if (heavy)
      cloth(
        body,
        coat,
        quilt,
        6,
        [
          [0.307, 0.126, 0.062, -0.121, 0.62],
          [0.455, 0.159, 0.109, -0.097, 1.18],
          [0.504, 0.131, 0.08, -0.085, 0.86],
        ],
        'top',
      )
  }
  // Each head has a mandibular taper and a forward profile. The eyes, lips
  // and brows are aligned to the same vertical coordinates on the face tile.
  const jaw = long ? 0.06 : 0.068
  cloth(
    head,
    skin,
    face,
    close ? 16 : 6,
    close
      ? [
          [0, 0.049, 0.051, 0, 0.51],
          [0.058, 0.046, 0.051, 0.003, 0.67],
          [0.084, 0.05, 0.067, 0.026, 0.51, -0.006],
          [0.098, jaw * 0.86, 0.078, 0.033, 0.78, -0.008],
          [0.11, jaw * 0.95, 0.085, 0.033, 0.96, -0.006],
          [0.117, jaw, 0.088, 0.031, 0.94],
          [0.125, jaw + 0.003, 0.091, 0.032, 1],
          [0.136, 0.074, 0.094, 0.029, 1.01],
          [0.146, 0.077, 0.097, 0.028, 0.98],
          [0.153, 0.079, 0.098, 0.028, 1.01],
          [0.164, 0.081, 0.1, 0.026, 1.05],
          [0.176, 0.082, 0.098, 0.024, 0.97],
          [0.187, 0.082, 0.098, 0.022, 0.98],
          [0.199, 0.082, 0.098, 0.021, 1.02],
          [0.221, 0.081, 0.096, 0.018, 1.01],
          [0.25, 0.072, 0.083, 0.014, 0.81],
          [0.281, 0.044, 0.047, 0.008, 0.56],
        ]
      : [
          [0, 0.055, 0.052, 0, 0.55],
          [0.103, 0.073, 0.103, 0.026, 0.84],
          [0.211, 0.088, 0.098, 0.021, 1.01],
          [0.281, 0.062, 0.068, 0.004, 0.79],
        ],
    false,
  )
  if (close) {
    for (const side of [-1, 1]) {
      cloth(
        head,
        skin,
        solid,
        5,
        [
          [0.131, 0.009, 0.012, 0.015, 0.78, 0, side * 0.081],
          [0.158, 0.014, 0.02, 0.015, 0.97, 0, side * 0.08],
          [0.184, 0.008, 0.012, 0.014, 0.83, 0, side * 0.079],
        ],
        false,
      )
    }
    if (style === 0) {
      for (const s of [-1, 1]) {
        const x = 0.034 * s
        panel(
          head,
          dark,
          [
            [x - 0.028, 0.172, 0.124],
            [x + 0.028, 0.172, 0.124],
            [x + 0.032, 0.195, 0.124],
            [x - 0.032, 0.195, 0.124],
          ],
          1.36,
        )
      }
      panel(head, dark, [
        [-0.015, 0.187, 0.125],
        [0.015, 0.187, 0.125],
        [0.015, 0.192, 0.125],
        [-0.015, 0.192, 0.125],
      ])
    }
  }
  const cap = style === 1,
    hat = heavy || cap
  const volume = style === 5 ? 0.104 : hat ? 0.099 : 0.09
  cloth(
    head,
    hat ? accent : hair,
    strands,
    close ? 14 : 5,
    close
      ? [
          [0.16, volume * 0.98, 0.113, 0.007, 0.55, hat ? 0.048 : style === 3 ? 0.076 : 0.066],
          [0.207, volume, 0.115, 0.003, 0.93, style === 3 ? 0.035 : 0.029],
          [0.24, volume * 0.995, 0.112, 0, 1.1, 0.012],
          [0.273, volume * 0.861, 0.095, 0.003, 1, 0, long ? -0.009 : 0.005],
          [heavy ? 0.304 : 0.293, volume * 0.605, 0.071, 0, 1.08, 0, long ? -0.012 : 0.008],
          [heavy ? 0.316 : 0.302, volume * 0.265, 0.038, -0.007, 0.94, 0, long ? -0.015 : 0.011],
        ]
      : [
          [0.16, volume, 0.113, 0.006, 0.73, 0.054],
          [heavy ? 0.326 : 0.288, volume * 0.78, 0.099, 0, 1.12],
        ],
    close || 'top',
  )
  if (cap && close)
    cloth(head, accent, solid, 10, [
      [0.207, 0.087, 0.087, 0.098, 0.6, -0.008],
      [0.216, 0.085, 0.084, 0.098, 1, -0.008],
    ])
  if (heavy && close)
    cloth(
      head,
      accent,
      jeans,
      12,
      [
        [0.183, 0.104, 0.121, 0.007, 0.71, 0.027],
        [0.22, 0.106, 0.123, 0.004, 1.13, 0.021],
      ],
      false,
    )
  if (long) {
    const pony = style === 2
    cloth(
      head,
      hair,
      strands,
      close ? 8 : 4,
      close
        ? [
            [pony ? -0.125 : -0.066, pony ? 0.027 : 0.091, 0.037, -0.136, 0.6, 0, 0.017],
            [0.011, pony ? 0.041 : 0.105, 0.063, -0.107, 0.95],
            [0.141, pony ? 0.053 : 0.112, 0.075, -0.072, 1.04],
            [0.221, pony ? 0.027 : 0.084, 0.061, -0.062, 0.79],
          ]
        : [
            [-0.062, pony ? 0.045 : 0.105, 0.05, -0.115, 0.7],
            [0.209, pony ? 0.049 : 0.107, 0.069, -0.06, 1],
          ],
    )
  }
  for (let side = 0; side < 2; side++) {
    const arm = 2 + side * 2,
      leg = 6 + side * 3
    const rolled = style === 3
    cloth(
      arm,
      coat,
      heavy ? quilt : jeans,
      close ? 7 : 4,
      close
        ? [
            [rolled ? -0.273 : -0.315, 0.056, 0.058, 0, 0.67],
            [-0.263, 0.064, 0.063, -0.004, 0.84],
            [-0.156, 0.068, 0.074, 0, 0.99],
            [-0.031, 0.074, 0.081, 0.007, 1.11],
            [0.035, 0.059, 0.061, 0.007, 1.02],
            [0.056, 0.031, 0.039, 0.005, 0.92],
          ]
        : [
            [-0.314, 0.054, 0.063, 0, 0.77],
            [0.04, 0.073, 0.082, 0.007, 1.05],
          ],
      close,
    )
    if (rolled && close)
      cloth(arm, coat, jeans, 8, [
        [-0.282, 0.069, 0.071, 0, 1.08],
        [-0.243, 0.073, 0.075, -0.004, 1.18],
      ])
    cloth(
      arm + 1,
      rolled ? skin : coat,
      rolled ? solid : jeans,
      close ? 6 : 4,
      close
        ? [
            [-0.252, 0.037, 0.043, 0, 0.63],
            [-0.229, rolled ? 0.036 : 0.048, rolled ? 0.039 : 0.054, 0, 0.95],
            [-0.205, rolled ? 0.039 : 0.051, rolled ? 0.041 : 0.052, 0.003, rolled ? 0.96 : 0.79],
            [-0.147, rolled ? 0.045 : 0.055, rolled ? 0.048 : 0.061, 0, 1.07],
            [-0.062, rolled ? 0.051 : 0.064, rolled ? 0.053 : 0.067, 0.005, 0.91],
            [0.026, rolled ? 0.046 : 0.055, rolled ? 0.047 : 0.058, 0, 0.83],
          ]
        : [
            [-0.248, 0.039, 0.045, 0, 0.69],
            [0.019, 0.058, 0.062, 0, 0.94],
          ],
      close,
    )
    const wrist = 12 + side
    if (close) {
      const inward = side ? -1 : 1
      const grip = side === 1 && style >= 2
      const cup = grip && heavy,
        phone = grip && rolled
      const handZ = cup ? 0.006 : 0.002
      cloth(
        wrist,
        skin,
        solid,
        6,
        [
          [-0.088, 0.019, 0.043, handZ, 0.86, 0, phone ? 0.019 : 0],
          [-0.054, 0.027, 0.046, handZ, 1, 0, phone ? 0.012 : 0],
          [0.017, 0.029, 0.036, 0, 0.81],
        ],
        'bottom',
      )
      // The local finger axis is -Y. After the forearm rotates the right
      // hand closes around a cup, a phone or the handles of a shopping bag.
      for (let digit = 0; digit < 4; digit++) {
        const z = (digit - 1.5) * 0.018 + handZ
        const length = [0.141, 0.161, 0.169, 0.155][digit]
        const knuckle = (cup ? 0.116 : grip ? 0.107 : 0.125) - [0.011, 0.003, 0, 0.004][digit]
        const curl = cup ? 0.045 : phone ? 0.022 : grip ? 0.034 : 0.019
        cloth(
          wrist,
          skin,
          solid,
          5,
          [
            [grip ? -knuckle - 0.018 : -length, 0.006, 0.007, z * 1.05, 0.78, 0, inward * curl],
            [-knuckle, 0.0095, 0.01, z, 1, 0, cup ? -0.014 : phone ? 0.013 : inward * 0.004],
            [-0.079, 0.013, 0.013, z, 0.91, 0, phone ? 0.023 : 0],
          ],
          'bottom',
        )
      }
      cloth(
        wrist,
        skin,
        solid,
        4,
        [
          [
            phone ? -0.058 : -0.097,
            0.008,
            0.009,
            cup ? 0.043 : 0.048,
            0.8,
            0,
            inward * (cup ? 0.074 : 0.033),
          ],
          [phone ? -0.046 : -0.061, 0.014, 0.016, 0.037, 1.02, 0, inward * (cup ? 0.05 : 0.032)],
          [-0.029, 0.016, 0.018, 0.021, 0.91, 0, inward * 0.015],
        ],
        'bottom',
      )
    } else
      cloth(
        wrist,
        skin,
        solid,
        4,
        [
          [-0.141, 0.023, 0.034, 0.012, 0.96],
          [0.004, 0.031, 0.043, 0, 0.82],
        ],
        false,
      )
    const taper = long ? 0.79 : style === 0 ? 1.05 : 1
    cloth(
      leg,
      pants,
      jeans,
      close ? 7 : 4,
      close
        ? [
            [-0.475, 0.064, 0.069, 0.007, 0.73],
            [-0.414, 0.072, 0.079, 0.004, 1.14],
            [-0.321, 0.079, 0.088, -0.003, 0.91],
            [-0.157, 0.09, 0.104, -0.008, 1.12],
            [-0.018, 0.087, 0.105, 0, 0.82],
            [0.026, 0.081, 0.089, -0.002, 0.62],
          ]
        : [
            [-0.471, 0.067, 0.076, 0, 0.85],
            [0.041, 0.101, 0.126, -0.006, 1],
          ],
      close ? 'bottom' : false,
    )
    cloth(
      leg + 1,
      pants,
      jeans,
      close ? 7 : 4,
      close
        ? [
            [-0.435, 0.056 * taper, 0.067, 0, 0.65],
            [-0.407, 0.059 * taper, 0.068, 0.009, 1.09],
            [-0.371, 0.06 * taper, 0.061, -0.004, 0.74],
            [-0.318, 0.059 * taper, 0.067, 0, 1.04],
            [-0.132, 0.072 * taper, 0.08, -0.013, 1.06],
            [-0.041, 0.063, 0.069, -0.004, 0.91],
            [0.027, 0.065, 0.071, 0, 0.88],
          ]
        : [
            [-0.429, 0.054 * taper, 0.062, 0, 0.83],
            [0.015, 0.075, 0.08, -0.007, 1.07],
          ],
      close ? 'top' : false,
    )
    if (close)
      cloth(
        leg + 2,
        style === 0 || style === 2 ? dark : white,
        solid,
        8,
        [
          [-0.077, 0.061, 0.147, 0.065, 0.59],
          [-0.052, 0.065, 0.15, 0.062, 1.01],
        ],
        'bottom',
      )
    cloth(
      leg + 2,
      shoe,
      trainers,
      close ? 8 : 5,
      close
        ? [
            [-0.059, 0.066, 0.148, 0.065, 0.85],
            [-0.013, 0.064, 0.136, 0.059, 1.06, -0.02],
            [0.026, 0.054, 0.086, 0.009, 0.91, -0.017],
            [0.046, 0.047, 0.067, 0.002, 0.73],
          ]
        : [
            [-0.078, 0.067, 0.142, 0.061, 0.83],
            [0.018, 0.059, 0.104, 0.025, 1, -0.032],
          ],
      'top',
    )
  }
  if (style === 1 || style === 4) {
    cloth(
      body,
      bag,
      canvas,
      close ? 8 : 5,
      close
        ? [
            [0.015, 0.136, 0.074, -0.154, 0.59],
            [0.058, 0.154, 0.101, -0.166, 1],
            [0.287, 0.154, 0.099, -0.158, 1.06],
            [0.392, 0.128, 0.083, -0.143, 0.95],
            [0.433, 0.071, 0.039, -0.13, 0.84],
          ]
        : [
            [0.025, 0.149, 0.086, -0.171, 0.75],
            [0.407, 0.144, 0.074, -0.15, 1.01],
          ],
    )
    if (close)
      for (const s of [-1, 1])
        cloth(
          body,
          bag,
          solid,
          4,
          [
            [0.155, 0.016, 0.008, 0.049, 0.69, 0, s * 0.185],
            [0.27, 0.024, 0.014, 0.129, 0.91, 0, s * 0.128],
            [0.383, 0.025, 0.014, 0.135, 1.04, 0, s * 0.113],
            [0.456, 0.024, 0.013, 0.101, 0.92, 0, s * 0.118],
            [0.487, 0.022, 0.016, 0.045, 0.94, 0, s * 0.137],
          ],
          false,
        )
  }
  if (style === 2 || style === 5) {
    cloth(carry, bag, canvas, close ? 8 : 4, [
      [-0.395, 0.071, 0.149, 0, 0.67],
      [-0.109, 0.067, 0.168, 0, 1.09],
    ])
    if (close)
      for (const s of [-1, 1])
        cloth(carry, bag, solid, 4, [
          [-0.12, 0.011, 0.014, s * 0.094, 0.79],
          [0.005, 0.011, 0.013, s * 0.014, 1],
        ])
  } else if (style === 4) {
    cloth(carry, white, solid, close ? 7 : 4, [
      [-0.051, 0.032, 0.032, 0, 0.73],
      [0.065, 0.043, 0.043, 0, 1.04],
    ])
    if (close)
      cloth(carry, dark, solid, 7, [
        [0.063, 0.045, 0.045],
        [0.082, 0.044, 0.044],
      ])
  } else if (style === 3) {
    cloth(carry, dark, solid, close ? 8 : 4, [
      [-0.067, 0.039, 0.009],
      [0.073, 0.039, 0.009],
    ])
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('rig', new T.Float32BufferAttribute(rig, 2))
  g.setIndex(indices)
  return g
}
