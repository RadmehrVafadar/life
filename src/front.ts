import * as T from 'three'
import { type Point, random } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// South side of Front Street East. The pilasters, sash pairs, repeating
// archivolts and lettering were measured in bays from street level.
const chalk = 0xe0dbd0,
  brass = 0xaa894c,
  metal = 0x443e37,
  ivory = 0xece8de
const rngSeed = 316
function elevation(b: Batch, signs: Batch, a: Point, d: Point) {
  const length = Math.hypot(d[0] - a[0], d[1] - a[1])
  const X = (d[0] - a[0]) / length,
    Z = (d[1] - a[1]) / length
  const yaw = Math.atan2(Z, X)
  const p = (u: number, y: number, out: number): Vec => [a[0] + u * X - out * Z, y, a[1] + u * Z + out * X]
  function block(
    x: number,
    y: number,
    v: number,
    w: number,
    h: number,
    depth: number,
    tint: number,
    surface = 0,
  ) {
    b.box(...p(x, y, v), w, h, depth, tint, surface, yaw)
  }
  function panel(
    x: number,
    y: number,
    v: number,
    w: number,
    h: number,
    tint: number,
    kind = 0,
    U = 1,
    V = 1,
  ) {
    b.quad(
      p(x - w / 2, y, v),
      p(x + w / 2, y, v),
      p(x + w / 2, y + h, v),
      p(x - w / 2, y + h, v),
      tint,
      kind,
      U,
      V,
    )
  }
  function label(x: number, y: number, v: number, w: number, h: number, id: number, project = false) {
    const point = (s: number, t: number) => (project ? p(x, y + t, v + s) : p(x + s, y + t, v))
    signs.quad(
      point(-w / 2, 0),
      point(w / 2, 0),
      point(w / 2, h),
      point(-w / 2, h),
      0xffffff,
      0,
      0.993,
      0.158,
      0.003,
      (5 - id) / 6 + 0.004,
    )
  }
  function crown(
    x: number,
    y: number,
    w: number,
    h: number,
    v: number,
    depth: number,
    tint: number,
    n = 10,
  ) {
    // Flattened top lights over the white paired sashes are elliptical.
    const at = (i: number, r: number, d: number) =>
      p(x + Math.cos((Math.PI * i) / n) * (w * 0.5 + r), y + Math.sin((Math.PI * i) / n) * (h + r), d)
    for (let i = 0; i < n; i++) {
      b.quad(at(i, 0, v), at(i, 0.121, v), at(i + 1, 0.121, v), at(i + 1, 0, v), tint)
      b.quad(at(i, 0, v), at(i + 1, 0, v), at(i + 1, 0, v - depth), at(i, 0, v - depth), 0xaaa299)
      b.quad(
        at(i, 0, v - depth),
        at(i + 1, 0, v - depth),
        p(x, y, v - depth),
        p(x, y, v - depth),
        0x354348,
        S.darkGlass,
      )
    }
  }
  return { length, block, panel, label, crown, p, disc: b }
}
type Side = ReturnType<typeof elevation>
function row(side: Side, rng: () => number, warehouse: boolean) {
  const { block, panel, crown, label, length: l } = side
  const columns = warehouse ? 8 : 12,
    pitch = l / columns
  const roof = warehouse ? 19.6 : 18.05
  const stone = warehouse ? 0xa09986 : chalk
  const trim = warehouse ? metal : ivory
  const base = warehouse ? S.brick : S.stone
  const level = warehouse ? 6.19 : 5.85
  const bands = warehouse ? 3 : 2
  const height = (roof - level - 0.92) / bands
  panel(
    l / 2,
    0,
    0.13,
    l,
    roof,
    warehouse ? 0xffddc2 : 0xfffdfb,
    base,
    l / (warehouse ? 2.48 : 5.48),
    roof / (warehouse ? 1.26 : 3.6),
  )
  for (let i = 0; i <= columns; i++) {
    const u = pitch * i
    block(u, level * 0.49, 0.173, 0.39, level, 0.57, stone)
    block(u, 0.335, 0.29, 0.55, 0.67, 0.58, stone)
    block(u, level - 0.59, 0.32, 0.48, 0.29, 0.39, trim)
    block(u, level - 0.73, 0.32, 0.49, 0.059, 0.4, stone)
    if (!warehouse) {
      block(u, (level + roof) / 2, 0.238, 0.34, roof - level, 0.33, stone)
      block(u, (level + roof) / 2, 0.402, 0.14, roof - level, 0.079, ivory)
    }
    if (i === columns) break
    const x = u + pitch / 2,
      w = pitch - 0.5
    const door = !warehouse && (i === 1 || i === 2)
    const bottom = door ? 0.02 : 0.54
    panel(x, bottom, 0.2, w, level - bottom - 1.46, 0xe2d5bf, i < 3 ? 43 : 44)
    if (bottom > 0.1) block(x, 0.29, 0.28, w, 0.61, 0.42, stone)
    block(x, level - 1.37, 0.263, w, 0.105, 0.138, trim)
    const frame = door ? 0x754b32 : trim
    for (const dx of [-w * 0.49, w * 0.49]) block(x + dx, 2.32, 0.284, 0.138, 4.64, 0.184, frame)
    if (door) {
      for (const dx of [-0.059, 0.059]) {
        block(x + dx, 1.59, 0.282, 0.086, 3.15, 0.134, frame)
        block(x + dx * 2.1, 1.34, 0.412, 0.028, 0.42, 0.048, brass, S.metal)
      }
      block(x, 3.17, 0.28, w, 0.135, 0.173, frame)
    }
    if (warehouse) crown(x, level - 1.57, w - 0.06, 1.06, 0.38, 0.16, stone)
    else {
      crown(x, level - 1.38, w - 0.041, 0.702, 0.374, 0.155, ivory)
      if (i === 1) label(x, 3.39, 0.398, 0.84, 0.5, 4)
      if (i > 2 && i < 7) label(x, 3.42, 0.398, 1.03, 0.48, 1)
    }
    for (let floor = 0; floor < bands; floor++) {
      const y = level + floor * height
      block(x, y + 0.04, 0.307, pitch, 0.208, 0.359, stone)
      const pair = warehouse ? 1 : 2
      for (let j = 0; j < pair; j++) {
        const span = (w + 0.08) / pair,
          cx = x + (j - (pair - 1) / 2) * span,
          opening = span - 0.177
        const top = y + height - (warehouse ? 1.42 : 1.37)
        const tint = [0x4e575b, 0x465057, 0x595956, 0x757269, 0x646d71][Math.floor(rng() * 5)]
        panel(cx, y + 0.28, 0.191, opening, top - y - 0.28, tint, S.darkGlass)
        const black = warehouse ? 0x463c32 : 0x998f7d
        if (rng() > 0.55) {
          const drop = 0.16 + rng() * 1.08
          panel(cx, top - drop, 0.21, opening * 0.97, drop, 0x978f7d, S.metal)
        }
        for (const dx of [-0.5, 0.5]) {
          block(cx + opening * dx, (top + y + 0.25) / 2, 0.263, 0.1, top - y - 0.22, 0.152, black)
        }
        block(cx, top, 0.26, opening, 0.104, 0.17, stone)
        block(cx, y + height * 0.374, 0.259, opening, 0.057, 0.104, black)
        block(cx, y + 0.26, 0.292, opening + 0.224, 0.153, 0.43, stone)
        crown(cx, top + 0.048, opening - 0.04, warehouse ? 0.87 : 0.514, 0.361, 0.16, stone, 8)
        if (warehouse) block(cx, top + 1.03, 0.349, 0.216, 0.317, 0.239, stone)
      }
    }
  }
  for (const [offset, H, D] of [
    [-1.01, 0.125, 0.53],
    [-0.62, 0.526, 0.42],
    [-0.29, 0.19, 0.74],
    [0.03, 0.25, 1.03],
    [0.203, 0.099, 1.18],
  ]) {
    block(l * 0.5, roof + offset, 0.29, l + 0.18, H, D, trim)
  }
  for (let x = 0.45; x < l; x += 0.75) block(x, roof - 0.48, 0.537, 0.17, 0.485, 0.361, trim)
  if (warehouse) {
    for (const u of [0.35, l - 0.38]) {
      block(u, 9.744, 0.81, 0.197, 4.42, 1.18, metal)
      for (const off of [-0.11, 0.11]) label(u + off, 7.583, 0.81, 1.145, 4.33, 3, true)
    }
  } else {
    label(l * 0.534, 5.394, 0.56, l * 0.474, 0.584, 2)
    const bracket = 2 * pitch + 0.22
    block(bracket, 5.06, 1.17, 0.082, 0.073, 1.71, metal)
    block(bracket, 4.53, 0.59, 0.083, 1.28, 0.076, metal)
    const p = side.p
    const disc = (i: number, t: number): Vec =>
      p(
        bracket + t,
        4.069 + 0.859 * Math.cos((i * Math.PI) / 12),
        1.32 + 0.859 * Math.sin((i * Math.PI) / 12),
      )
    for (let i = 0; i < 24; i++) bDisc(side, disc, i)
    for (const off of [-0.122, 0.122]) label(bracket + off, 3.306, 1.314, 1.543, 1.549, 0, true)
    for (const i of [3, 5]) {
      const x = i * pitch
      block(x, 3.86, 0.96, 0.11, 0.61, 1.134, metal)
      for (const sign of [-1, 1]) label(x + sign * 0.062, 3.585, 0.962, 1.093, 0.55, 1, true)
    }
  }
}
function bDisc(side: Side, disc: (i: number, t: number) => Vec, i: number) {
  const a = disc(i, -0.11),
    b = disc(i, 0.11),
    c = disc(i + 1, 0.11),
    d = disc(i + 1, -0.11)
  side.disc.quad(a, b, c, d, metal)
  for (const t of [-0.11, 0.11]) {
    const middle = side.p(side.length / 6 + 0.22 + t, 4.069, 1.32)
    side.disc.quad(disc(i, t), disc(i + 1, t), middle, middle, ivory)
  }
}

function penthouse(b: Batch, labels: Batch) {
  const { length, block, panel } = elevation(b, labels, [-51.5, 68.9], [-72, 82.6])
  const width = length / 16
  panel(length / 2, 17.09, 0.1, length, 3.71, 0xd9d6ca)
  for (let i = 0; i < 16; i++) {
    const x = width * (0.5 + i)
    panel(x, 18.013, 0.149, width - 0.116, 2.347, i % 5 === 0 ? 0x5e625f : 0x454b51, S.darkGlass)
    block(x + width / 2 - 0.048, 18.86, 0.183, 0.064, 3.68, 0.109, 0x646864, S.metal)
    block(x, 19.65, 0.18, width, 0.084, 0.119, 0x6a716f, S.metal)
  }
  for (const y of [17.24, 17.76, 20.57])
    block(length / 2, y, 0.234, length, 0.084, 0.192, 0x9e9d94, S.metal)
  block(length / 2, 20.81, 0.37, length + 0.412, 0.192, 1.44, 0xd7d8cd)
}

function lettering(signs: Batch) {
  const art = document.createElement('canvas')
  art.width = 768
  art.height = 1536
  const ctx = art.getContext('2d')
  if (!ctx) return
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const write = (row: number, text: string, font: string, color: string, y = 128, w = 722) => {
    ctx.fillStyle = color
    ctx.font = font
    ctx.fillText(text, 384, row * 256 + y, w)
  }
  ctx.fillStyle = '#fff7e1'
  ctx.beginPath()
  ctx.ellipse(384, 128, 372, 124, 0, 0, Math.PI * 2)
  ctx.fill()
  write(0, '❦', '100px Georgia', '#d48518', 60)
  write(0, 'BENARES', 'bold 104px Georgia', '#ae422c', 138, 626)
  write(0, 'CUCINA INDIAN', '36px Arial', '#934839', 193, 429)
  ctx.fillStyle = '#192325'
  ctx.fillRect(0, 256, 768, 256)
  write(1, 'fresh', 'italic bold 201px Georgia', '#f2f4ef')
  write(2, 'M O O R E    ·    P E A R S A L L    L E A T H E R S', 'bold 170px Georgia', '#242323')
  ctx.fillStyle = '#29272a'
  ctx.fillRect(0, 768, 768, 256)
  for (const [i, s] of Array.from('WINNERS').entries())
    write(3, s, 'bold 43px Arial', '#f5eae2', 24 + 34.35 * i)
  write(4, '49', 'bold 166px Georgia', '#dbb669')
  const map = new T.CanvasTexture(art)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0x746c54,
    roughness: 0.56,
    alphaTest: 0.45,
    side: T.DoubleSide,
  })
  const mesh = signs.mesh(material)
  mesh.geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      signs.tiles.filter((_, i) => i % 3 !== 2),
      2,
    ),
  )
  return mesh
}

export function createFront(material: T.Material) {
  const front = new T.Group(),
    b = new Batch(),
    signs = new Batch()
  const rng = random(rngSeed)
  row(elevation(b, signs, [-80.63, 85.19], [-117.72, 109.42]), rng, false)
  row(elevation(b, signs, [-117.72, 109.42], [-138.45, 123.2]), rng, true)
  penthouse(b, signs)
  front.name = 'Front Street East, 39 to 59'
  front.add(b.mesh(material, true))
  const labels = typeof document === 'undefined' ? null : lettering(signs)
  if (labels) front.add(labels)
  return front
}
