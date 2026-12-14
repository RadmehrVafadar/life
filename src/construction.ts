import * as T from 'three'
import { random, type Point } from './geo.ts'
import { Batch, Surface as S, type Vec } from './mesh.ts'

// The August 2026 Front St view shows green debris netting up to the base
// of the cone. The mural at the Berczy Park end stays open between returns.
function run(a: Point, b: Point) {
  const x = b[0] - a[0],
    z = b[1] - a[1]
  const length = Math.hypot(x, z),
    dx = x / length,
    dz = z / length
  const at = (u: number, y: number, d = 0): Vec => [a[0] + dx * u - dz * d, y, a[1] + dz * u + dx * d]
  const plan = (u: number, d = 0): Point => [a[0] + dx * u - dz * d, a[1] + dz * u + dx * d]
  const box = (
    batch: Batch,
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    t: number,
    color: number,
    k: number = S.plain,
  ) => {
    batch.box(...at(u, y, d), w, h, t, color, k, Math.atan2(z, x))
  }
  const strip = (u: number, v: number, d: number, t: number) => [
    ...plan(u, d),
    ...plan(v, d),
    ...plan(v, t),
    ...plan(u, t),
  ]
  return { at, plan, length, box, strip }
}
type Run = ReturnType<typeof run>
const westSouth: Point = [-95.05, 67.32]
const eastSouth: Point = [-62.55, 45.23]
const eastNorth: Point = [-64.4, 39.2]
const westNorth: Point = [-104.68, 51.84]
const south = run(westSouth, eastSouth)
const front = run(eastSouth, eastNorth)
const north = run(eastNorth, westNorth)
const canopySouth: Point = [-61.49, 49.25],
  canopyNorth: Point = [-63.58, 38.56]
const sign = run(canopySouth, canopyNorth)
const frontWalk = run([-82.87, 63.66], canopySouth)
const northWalk = run(canopyNorth, [-105.34, 50.56])
const stairA = 15.6,
  stairB = stairA + 3.15,
  stairDepth = 2.03
const stair = run(south.plan(stairA, stairDepth), south.plan(stairB, stairDepth))
const base = 3.41,
  lift = 1.934

// Leave the covered footways and the entrance on Wellington walkable.
export const constructionFootprints = [
  sign.strip(0.01, 9.56, -0.12, 0.03),
  sign.strip(2.1, 8.63, -1.49, -0.13),
  frontWalk.strip(0.12, frontWalk.length - 0.09, -0.1, 0.04),
  northWalk.strip(3.7, 20.3, -1.83, -1.47),
  northWalk.strip(21.78, northWalk.length - 0.8, -1.83, -1.47),
  south.strip(0, south.length, -1.56, -0.36),
  south.strip(stairA, stairB, -0.1, stairDepth),
]

const galvanized = 0x949997,
  shade = 0x454947
function pole(b: Batch, a: Vec, c: Vec, r = 0.025, tone = galvanized, n = 5) {
  b.rod(a, c, r, r, tone, S.metal, n)
}

class Net {
  points: number[] = []
  uv: number[] = []
  hem: number[] = []
  colors: number[] = []
  indices: number[] = []
  // Each roll is overlapped at the hem. The edge ties draw in the mesh
  // and the unrestrained centre of each panel bows away from the rails.
  hang(w: Run, low: number, high: number, bays: number, shade: number, depth = 0.078, slack = 0.1) {
    const n = bays * 3,
      count = Math.max(1, Math.round((high - low) / (lift * 1.75)))
    const tint = new T.Color(0x14674e)
    const rng = random(Math.round(3703 * w.length + 31 * low))
    for (let band = 0; band < count; band++) {
      const index = this.points.length / 3
      const bottom = low + ((high - low) * band) / count,
        h = (high - low) / count
      const fade = shade * (0.9 + 0.17 * rng())
      for (const [j, v] of [0, 0.065, 0.43, 0.89, 1].entries()) {
        for (let i = 0; i <= n; i++) {
          const u = (i / n) * w.length
          const tie = Math.sin(((i % 3) * Math.PI) / 3)
          const sag = tie * slack * (0.55 + 1.5 * rng())
          const scallop = (0.35 + 0.65 * Math.cos(2.7 * u + band * 3)) * Math.sin(v * Math.PI)
          const edge = i === 0 || i === n ? 0.07 : 1
          const ripple = (v === 0 ? 0.5 : v === 1 ? -0.42 : 0) + scallop + 0.25 * (rng() - 0.5)
          const d = depth + edge * (ripple * slack + sag * 0.51)
          const y = bottom + h * v - sag * 0.55 + (v === 0 && band > 0 ? -0.18 : 0)
          const light = fade * (j === 0 ? 0.64 : 1) * (0.94 + 0.09 * rng())
          this.points.push(...w.at(u, y, d))
          this.uv.push(u, y)
          this.hem.push(v)
          this.colors.push(tint.r * light, tint.g * light, tint.b * light)
          if (i && j) {
            const a = index + (j - 1) * (n + 1) + i - 1,
              c = a + n + 1
            this.indices.push(a, a + 1, c + 1, a, c + 1, c)
          }
        }
      }
    }
  }
  mesh(shared: T.Material) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('hem', new T.Float32BufferAttribute(this.hem, 1))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const m = new T.MeshStandardMaterial({
      roughness: 0.94,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    })
    const time = shared instanceof T.ShaderMaterial ? shared.uniforms.uTime : undefined
    m.customProgramCacheKey = () => 'gooderham-safety-net-v1'
    m.onBeforeCompile = (shader) => {
      shader.uniforms.netTime = time ?? { value: 0 }
      shader.vertexShader =
        'attribute float hem; varying float netHem; varying vec2 netUV; uniform float netTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        netUV=uv;
        netHem=hem;
        float pinned=smoothstep(3.4,5.,position.y)*sin(uv.x*3.17)*sin((uv.y-3.41)*1.624);
        transformed+=normal*(.022*pinned*sin(netTime*1.37+uv.x*.93+uv.y*.65));`,
        )
      shader.fragmentShader =
        'varying float netHem; varying vec2 netUV;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        // Fine warp and weft resolve only at arm's length. The filter
        // removes high frequency shimmer in both eyes at street distance.
        vec2 grid=netUV*vec2(101.,74.);
        vec2 thread=cos(grid*6.28318)*(1.-smoothstep(vec2(.22),vec2(.65),fwidth(grid)));
        float fold=netUV.y+.031*sin(netUV.x*2.56)+.072*sin(netUV.y*1.11+netUV.x*.87);
        float wrinkle=sin(25.*fold+.41*sin(35.*fold+netUV.x*5.1));
        float seam=smoothstep(.964,.998,cos(3.01*netUV.x+.28*sin(3.*netUV.y)));
        float angle=abs(dot(normal,normalize(vViewPosition)));
        float windward=1.-smoothstep(.13,.9,angle);
        float visible=1.-smoothstep(.045,.17,fwidth(fold));
        float threads=thread.x+thread.y;
        float edge=netHem-.012*sin(3.9*netUV.x+.46*sin(8.*netUV.x));
        float crease=1.-smoothstep(.018,.058,abs(edge-.05));
        float flap=(1.-smoothstep(.08,.27,edge))*cos(49.*edge+.7*sin(2.4*netUV.x));
        diffuseColor.a=clamp(.733+.182*windward+.044*wrinkle*visible+.12*seam+.11*threads,.41,.98);
        // Use the diffuse light lobes on the dyed fibres. A continuous
        // dielectric highlight across the gaps would gild the whole fold.
        vec3 fabric=reflectedLight.directDiffuse*.64+reflectedLight.indirectDiffuse*.82+
          reflectedLight.indirectSpecular*.056;
        outgoingLight=fabric*(1.+visible*(.12*wrinkle-.19*seam-.37*crease+.18*flap)+.058*threads)/(1.+fabric.g*.86);
        #include <opaque_fragment>`,
        )
    }
    const mesh = new T.Mesh(g, m)
    mesh.name = 'Green woven debris screen'
    mesh.receiveShadow = true
    return mesh
  }
}

function staging(
  w: Run,
  bays: number,
  levels: number,
  net: Net,
  outline: Batch,
  b: Batch,
  exposure = 1,
  tower = false,
) {
  const { at: p, length: l, box } = w
  const top = base + levels * lift
  net.hang(w, base - 0.16, top - 0.16, bays, exposure, 0.08, tower ? 0.044 : 0.118)
  const nodes = tower
    ? [0, 0.17, 0.5, 0.83, 1].map((f) => f * l)
    : Array.from({ length: bays + 1 }, (_, i) => (l * i) / bays)
  const post = (u: number, d: number) =>
    pole(b, p(u, w === north && d === 0 ? base : 0, d), p(u, top + 0.064, d), 0.026, galvanized)
  for (const u of nodes) {
    post(u, 0)
    post(u, -1.07)
    if (w !== north) box(b, u, 0.049, 0, 0.176, 0.088, 0.152, shade, S.metal)
    pole(b, p(u, base, -1.21), p(u, base, 0.074), 0.038)
  }
  for (let k = 0; k <= levels; k++) {
    const h = base + lift * k
    const step = k === levels || k === 0 || k % 3 === 0
    if (step) {
      const width = k === levels ? 1.44 : 1.18
      box(outline, l * 0.5, h - 0.046, -0.52, l + 0.08, 0.092, width, 0x504d40)
      box(outline, l * 0.5, h + 0.001, 0.041, l + 0.06, 0.088, 0.039, 0x777368, S.metal)
    }
    if (k === levels) break
    for (const d of [0, -1.055]) {
      pole(b, p(0, h, d), p(l, h, d), 0.031, 0x70716b, 4)
      for (const rail of [0.498, 1.013]) pole(b, p(0, h + rail, d), p(l, h + rail, d), 0.018, galvanized, 4)
    }
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1],
        c = nodes[i]
      const odd = (i + k) % 2 === 1
      if (tower || i % 3 !== 0) {
        pole(
          b,
          p(a, h + (odd ? 0.06 : lift - 0.06), -0.031),
          p(c, h + (odd ? lift - 0.06 : 0.06), -0.031),
          0.021,
          0xa1a7a4,
          4,
        )
      }
      if (i % 2 === 1 || tower) pole(b, p(a, h, -1.137), p(a, h, 0.056), 0.024, galvanized, 4)
      if (tower || k === 0) pole(b, p(a, h - 0.056, 0), p(a, h + 0.062, 0), 0.05, 0x5c5b54, 5)
    }
  }
  for (let i = 1; i <= bays; i++) {
    const u = ((i - 0.5) * l) / bays
    box(outline, u, top + 0.034, -0.58, l / bays - 0.016, 0.061, 1.46, 0xa79a79)
    box(outline, u, top + 0.052, 0.118, l / bays - 0.018, 0.067, 0.082, 0x9e9b86, S.metal)
  }
}

function stairTower(net: Net, outline: Batch, b: Batch) {
  const endA = run(south.plan(stairA), south.plan(stairA, stairDepth))
  const endB = run(south.plan(stairB, stairDepth), south.plan(stairB))
  const top = base + lift * 10
  for (const w of [stair, endA, endB]) {
    net.hang(w, base - 0.08, top, 2, 0.74, 0.067, 0.064)
    const { at: p, length: l } = w
    for (const u of [0, l * 0.5]) pole(b, p(u, 0), p(u, top + 0.12), 0.029)
    for (let k = 0; k < 10; k++) {
      const h = base + k * lift
      pole(b, p(0, h), p(l, h), 0.03)
      pole(b, p(0, h + 0.923), p(l, h + 0.923), 0.021)
      pole(b, p(0, h + (k % 2 ? 0 : lift)), p(l, h + (k % 2 ? lift : 0)), 0.022)
    }
  }
  const { at: p, box } = stair
  box(outline, 1.55, top, -1.01, 3.4, 0.129, 2.24, 0x8e8f7f)
  for (let k = 0; k < 10; k++) {
    const h = base + lift * k
    const slope = k % 2 === 0 ? 1 : -1
    const start = slope > 0 ? 0.33 : 2.82
    const end = start + slope * 2.49
    box(b, start, h, -0.99, 0.63, 0.114, 1.96, shade, S.metal)
    const d = k % 2 ? -0.56 : -1.45
    for (const side of [d - 0.396, d + 0.396]) {
      pole(b, p(start, h, side), p(end, h + lift, side), 0.069, shade, 4)
      pole(b, p(start, h + 0.91, side), p(end, h + lift + 0.91, side), 0.023)
      pole(b, p(start, h, side), p(start, h + 0.91, side), 0.02)
    }
    for (let i = 0; i < 11; i++) {
      const u = start + (slope * 2.49 * i) / 11,
        v = u + slope * 0.251,
        y = h + (lift * (i + 1)) / 11
      b.quad(p(u, y, d + 0.39), p(v, y, d + 0.39), p(v, y, d - 0.39), p(u, y, d - 0.39), 0x707773, S.metal)
    }
  }
}

// Atlas regions for the two signs lashed to the Church St scaffold, the
// postered hoarding on Wellington and the exposed plywood on Front.
function hoardingMap() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 768
  const c = canvas.getContext('2d')
  if (!c) return null
  c.scale(0.75, 0.75)
  const rng = random(149)
  const rect = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  const white = '#f4efd8'
  const label = (s: string, x: number, y: number, w: number, h: number, ink = white) => {
    c.save()
    c.fillStyle = ink
    c.font = '900 100px Arial, sans-serif'
    c.textAlign = 'center'
    c.translate(x, y)
    c.scale(w / c.measureText(s).width, h / 70)
    c.fillText(s, 0, 0)
    c.restore()
  }
  const oval = (x: number, y: number, rx: number, ry: number, ink: string, tilt = 0) => {
    c.beginPath()
    c.ellipse(x, y, rx, ry, tilt, 0, 2 * Math.PI)
    c.fillStyle = ink
    c.fill()
  }
  const green = c.createLinearGradient(0, 0, 1500, 320)
  green.addColorStop(0, '#195c28')
  green.addColorStop(0.38, '#366a30')
  green.addColorStop(1, '#155326')
  rect(0, 0, 1536, 512, green)
  const rabbit = (x: number, y: number, scale: number) => {
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    oval(0, -75, 24, 105, white, -0.194)
    oval(61, -73, 27, 95, white, 0.155)
    oval(41, 34, 66, 61, white, 0.11)
    oval(80, 51, 27, 20, white)
    oval(6, 162, 60, 124, white)
    oval(72, 125, 52, 15, white, 0.33)
    oval(34, 274, 68, 21, white)
    oval(62, 20, 5, 7, '#382f1e')
    c.restore()
  }
  rabbit(30, 188, 1)
  const lines = ['KEEP', 'CALM', 'WE', 'ARE', 'OPEN', 'DURING', 'CONSTRUCTION']
  for (const [i, line] of lines.entries()) {
    label(
      line,
      345,
      [152, 209, 254, 314, 374, 410, 443][i],
      [258, 268, 106, 174, 256, 197, 310][i],
      [49, 47, 32, 47, 48, 27, 24][i],
    )
  }
  const gold = c.createLinearGradient(615, 0, 808, 0)
  gold.addColorStop(0, '#813512')
  gold.addColorStop(0.16, '#cb6120')
  gold.addColorStop(0.48, '#eca536')
  gold.addColorStop(0.79, '#b55812')
  gold.addColorStop(1, '#712910')
  c.save()
  c.beginPath()
  c.moveTo(588, 48)
  c.lineTo(817, 48)
  c.lineTo(785, 464)
  c.lineTo(624, 464)
  c.closePath()
  c.clip()
  rect(570, 22, 256, 446, gold)
  rect(586, 44, 228, 37, '#efdbab')
  rect(622, 445, 166, 13, white)
  rabbit(706, 320, 0.47)
  label('Pilsner', 707, 177, 176, 38, '#ab2320')
  c.restore()
  oval(702, 48, 114, 18, '#fae8bf')
  label('$8', 1080, 413, 421, 232)
  c.save()
  c.translate(1065, 155)
  c.rotate(-0.19)
  rect(-145, -51, 290, 95, '#98291f')
  label('Pilsner', 0, 23, 256, 60)
  c.restore()
  label('FLATIRON', 1433, 98, 144, 21)
  label('& FIRKIN', 1433, 130, 132, 18)
  for (let i = 0; i < 2; i++) {
    const y = 191 + i * 137
    rect(1378, y, 113, 113, white)
    for (let u = 0; u < 16; u++)
      for (let v = 0; v < 16; v++) if (rng() > 0.51) rect(1386 + u * 6, y + 7 + v * 6, 6, 6, '#242820')
    for (const [x, v] of [
      [1385, 8],
      [1456, 8],
      [1385, 78],
    ]) {
      rect(x, y + v, 27, 27, '#242820')
      rect(x + 5, y + v + 5, 17, 17, white)
      rect(x + 9, y + v + 9, 9, 9, '#242820')
    }
  }
  rect(0, 468, 1536, 44, '#272321')
  for (let i = 0; i < 7; i++) {
    const x = i * 220
    c.beginPath()
    c.moveTo(x, 512)
    c.lineTo(x + 88, 512)
    c.lineTo(x + 138, 468)
    c.lineTo(x + 50, 468)
    c.closePath()
    c.fillStyle = '#f6cb32'
    c.fill()
  }
  const burgundy = '#722e2c'
  rect(1536, 0, 512, 1024, burgundy)
  for (let i = 0; i < 10; i++) {
    c.beginPath()
    c.moveTo(1790, 585)
    c.arc(1790, 585, 633, i * Math.PI * 0.2, i * Math.PI * 0.2 + 0.23)
    c.fillStyle = '#f1d9bd26'
    c.fill()
  }
  label('FLATIRON', 1792, 68, 218, 32)
  label('& FIRKIN', 1792, 107, 183, 27)
  label('DOUBLE', 1792, 266, 434, 130)
  label('BAR RAIL', 1792, 401, 452, 116)
  rect(1671, 502, 256, 293, '#d5c5ab')
  rect(1681, 528, 235, 242, '#f0eae2')
  oval(1799, 527, 116, 41, '#e5ddb8')
  oval(1799, 780, 126, 24, '#dedbd1')
  oval(1863, 462, 88, 37, '#ece292', -0.56)
  rect(1779, 461, 43, 100, '#f7f1d8')
  oval(1638, 562, 92, 88, '#a53e28')
  label('$10', 1639, 594, 133, 67)
  label('SUNDAY TO', 1792, 912, 468, 88)
  label('WEDNESDAY', 1792, 1006, 463, 80)
  for (let i = 0; i < 4; i++) {
    const x = 256 * i
    rect(x, 512, 256, 512, ['#887c60', '#c04a78', '#182533', '#25212e'][i])
    if (i < 2) {
      oval(x + 166, 768, 85, 143, i === 0 ? '#b5cbc5' : '#5b2b30', 0.33)
      oval(x + 148, 723, 49, 77, i === 0 ? '#ebd796' : '#ca8c76', 0.19)
    } else {
      for (let j = 0; j < 4; j++) rect(x + 28 + j * 44, 610 + j * 18, 19, 165, '#795454')
    }
    label(['miu miu', 'GLOSSIEST', 'BEYOND', 'RUN IT'][i], x + 127, 600, 193, 39)
    label(['FLEUR DE LAIT', 'CASTING', 'ORDINARY', 'BACK'][i], x + 127, 913, 220, 43)
  }
  rect(1024, 512, 512, 512, '#b88a58')
  for (let i = 0; i < 1800; i++) {
    const x = 1025 + rng() * 507,
      y = 512 + rng() * 510
    rect(x, y, 0.6 + rng() * 2, rng() * 143, rng() > 0.5 ? '#572f1b42' : '#ffe8b63b')
  }
  for (let i = 0; i < 7; i++)
    oval(1045 + rng() * 454, 548 + rng() * 399, 3 + rng() * 3, 8 + rng() * 20, '#502b2063')
  for (let i = 0; i < 35000; i++)
    rect(rng() * 2048, rng() * 1024, rng() * 2.1, rng() * 4, rng() > 0.45 ? '#26180d31' : '#fff9e729')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

type PrintRegion = 'lager' | 'rail' | 'posters' | 'wood'
const regions = {
  lager: [0, 0, 1536, 512],
  rail: [1536, 0, 512, 1024],
  posters: [0, 512, 1024, 512],
  wood: [1024, 512, 512, 512],
}
function printed(
  batch: Batch,
  w: Run,
  x: number,
  width: number,
  y: number,
  h: number,
  d: number,
  kind: PrintRegion,
) {
  const [a, b, c, e] = regions[kind]
  const cloth = kind === 'lager' || kind === 'rail'
  const cols = cloth ? Math.ceil(width * 5) : 1,
    rows = cloth ? Math.ceil(h * 5) : 1
  const pt = (u: number, v: number) => {
    const billow = cloth ? Math.sin(Math.PI * u) * Math.sin(Math.PI * v) : 0
    const ripple = 0.054 * Math.sin(33 * u + v * 6) + 0.018 * Math.sin(v * 8 - 63 * u)
    return w.at(x + u * width, y + h * v - billow * 0.043, d + (ripple + 0.032) * billow)
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const u = i / cols,
        v = j / rows,
        r = (i + 1) / cols,
        t = (j + 1) / rows
      batch.quad(
        pt(u, v),
        pt(r, v),
        pt(r, t),
        pt(u, t),
        0xffffff,
        0,
        (c - 5) / 2048 / cols,
        (e - 5) / 1024 / rows,
        (a + 2.5 + u * (c - 5)) / 2048,
        1 - (b + e - 2.5 - v * (e - 5)) / 1024,
      )
    }
}
function printedMesh(batch: Batch) {
  const mesh = batch.mesh(
    new T.MeshStandardMaterial({ map: hoardingMap(), roughness: 0.87, side: T.DoubleSide }),
  )
  const tile = mesh.geometry.getAttribute('tile')
  const uv = new T.BufferAttribute(new Float32Array(tile.count * 2), 2)
  for (let i = 0; i < tile.count; i++) uv.setXY(i, tile.getX(i), tile.getY(i))
  mesh.geometry.setAttribute('uv', uv)
  mesh.name = 'Flatiron and Firkin construction banners'
  return mesh
}

// Independent gantries carry the covered pedestrian route. The outside
// standards sit on footplates rather than sinking through the pavement.
function gantry(w: Run, b: Batch, deck: Batch, barrier: boolean) {
  const { at: p, length: l, box } = w
  const bays = Math.ceil(l / 2.94)
  const depth = w === sign ? 2.53 : 1.93
  for (let i = 0; i <= bays; i++) {
    const u = w === northWalk && i === 0 ? 0.39 : (i * l) / bays
    for (const d of [0, -depth]) {
      pole(b, p(u, 0.03, d), p(u, base + 0.26, d), 0.028, 0xafb0a9, 6)
      box(b, u, 0.022, d, 0.24, 0.044, 0.2, shade, S.metal)
      for (const y of [0.318, 1.32, 2.916, 3.316]) {
        pole(b, p(u, y - 0.032, d), p(u, y + 0.043, d), 0.048, 0x6f7069)
      }
      if (i % 5 === 1 && !barrier) {
        for (let k = 0; k < 7; k++)
          pole(b, p(u, 0.24 + 0.16 * k, d), p(u, 0.32 + 0.16 * k, d), 0.033, 0xeab94b)
      }
    }
    pole(b, p(u, base - 0.16, 0.11), p(u, base - 0.16, -depth - 0.06), 0.052, 0x7d827c, 5)
    if (i === bays) continue
    const span = l / bays
    if (!barrier && i % 3 === 1) pole(b, p(u, 0.22), p(u + span, base - 0.14), 0.023)
    if (barrier) {
      for (const y of [0.21, 0.68, 1.209]) {
        pole(b, p(u, y), p(u + span, y), 0.025)
      }
      if (w === sign || i % 3 === 0) {
        for (let j = 1; j < 17; j++) {
          const a = u + (span * j) / 17
          b.quad(
            p(a, 0.215, -0.024),
            p(a + 0.006, 0.215, -0.024),
            p(a + 0.006, 1.208, -0.024),
            p(a, 1.208, -0.024),
            0x6c7165,
            S.metal,
          )
        }
        for (let j = 1; j < 6; j++) {
          const y = 0.21 + j * 0.164
          b.quad(
            p(u, y, -0.018),
            p(u + span, y, -0.018),
            p(u + span, y + 0.007, -0.018),
            p(u, y + 0.007, -0.018),
            0x68695c,
            S.metal,
          )
        }
      }
    }
    for (let j = 0; j < 5; j++) {
      const x = u + (span * (j + 0.5)) / 5
      const y = base - 0.037 - (j % 2) * 0.006
      box(b, x, y, -depth * 0.5, span / 5 - 0.018, 0.079, depth + 0.085, 0x716451)
    }
  }
  for (const d of [0, -depth]) {
    pole(b, p(-0.09, 2.87, d), p(l + 0.09, 2.87, d), 0.028)
    pole(b, p(-0.09, 3.31, d), p(l + 0.09, 3.31, d), 0.039)
  }
  box(deck, l * 0.5, base, -depth * 0.5, l, 0.076, depth + 0.086, 0x746950)
  if (w === northWalk)
    for (const y of [base + 0.49, base + 0.977]) {
      pole(b, p(0.05, y), p(l - 0.05, y), 0.024)
      for (let i = 0; i <= bays; i++) pole(b, p((l * i) / bays, base), p((l * i) / bays, y), 0.021)
    }
}

function barriers(b: Batch, prints: Batch, net: Net) {
  const { at: p, box } = sign
  net.hang(run(canopySouth, sign.plan(9.56)), 0.15, 3.27, 5, 0.34, -1.138, 0.051)
  printed(prints, sign, 1.35, 4.57, 1.294, 1.475, 0.074, 'lager')
  printed(prints, sign, 8.42, 1.041, 0.185, 3.08, 0.081, 'rail')
  for (const [u, l, y, h] of [
    [1.35, 4.57, 1.294, 1.475],
    [8.42, 1.041, 0.185, 3.08],
  ]) {
    for (const x of [u + 0.054, u + l - 0.054])
      for (const v of [y + 0.042, y + h - 0.041]) {
        const to = v < 1 ? 0.212 : v < 1.6 ? 1.21 : v < 3 ? 2.87 : 3.31
        pole(b, p(x, v, 0.083), p(x, to, 0.012), 0.007, 0xc9c6b7)
        pole(b, p(x, v, 0.071), p(x, v, 0.082), 0.018, 0xa4a388)
      }
  }
  for (const y of [0.14, 1.225, 2.86]) {
    pole(b, p(0.07, y, 0.01), p(9.56, y, 0.01), 0.022)
  }
  for (const u of [1.356, 5.976, 8.39, 9.51]) pole(b, p(u, 0.033, 0.003), p(u, 3.45, 0.003), 0.025)
  box(b, 4.58, 3.3, 0.048, 0.65, 0.042, 0.027, 0xdb6823)
  for (const wall of [northWalk, frontWalk]) {
    const start = wall === northWalk ? 3.7 : 0.014
    const n = Math.floor((wall.length - start) / 1.184)
    for (let i = 0; i < n; i++) {
      const u = start + i * 1.184
      if (wall === northWalk && i === 14) continue
      printed(prints, wall, u, 1.173, 0.11, 2.33, -1.541, 'wood')
      wall.box(b, u, 1.21, -1.59, 0.048, 2.39, 0.117, 0x61432e)
      if (i % 4 === 0) wall.box(b, u + 0.56, 2.45, -1.45, 0.377, 0.056, 0.127, 0xe4d89b, S.lamp)
    }
    if (wall === northWalk) {
      printed(prints, wall, 4.13, 4.22, 0.51, 1.807, -1.515, 'posters')
    }
  }
}

export function createConstruction(material: T.Material): T.Group {
  const group = new T.Group(),
    detail = new T.Group()
  group.name = 'Gooderham restoration, August 2026'
  detail.name = 'Scaffold detail'
  const net = new Net()
  const shell = new Batch(),
    tubes = new Batch(),
    siding = new Batch()
  staging(front, 4, 11, net, shell, tubes, 0.37, true)
  staging(south, 18, 10, net, shell, tubes, 1.43)
  staging(north, 19, 10, net, shell, tubes, 0.82)
  stairTower(net, shell, tubes)
  // Short shoulders beside the higher turret platform and two narrow
  // end curtains. No mesh crosses the mural facing Berczy Park.
  for (const [w, start] of [
    [south, south.length - 3.9],
    [north, 0],
  ] as const) {
    const upper = run(w.plan(start), w.plan(start + 3.9))
    net.hang(upper, base + 10 * lift - 0.08, base + 11 * lift - 0.15, 2, 0.84)
    const p = upper.at
    for (const u of [0, 1.95, 3.9]) pole(tubes, p(u, base + 10 * lift), p(u, base + 11 * lift), 0.027)
    upper.box(shell, 1.95, base + 11 * lift, -0.535, 4, 0.11, 1.17, 0x867967)
  }
  for (const edge of [
    run(south.plan(0, -1.55), westSouth),
    run(westNorth, north.plan(north.length, -1.74)),
  ]) {
    net.hang(edge, base, base + 10 * lift, 1, 0.85)
  }
  gantry(frontWalk, tubes, shell, true)
  gantry(northWalk, tubes, shell, false)
  gantry(sign, tubes, shell, false)
  barriers(tubes, siding, net)
  const roof = shell.mesh(material)
  roof.name = 'Scaffold platforms and canopy'
  const braces = tubes.mesh(material)
  braces.name = 'Tubular staging, stairs and fence'
  detail.add(braces, printedMesh(siding))
  group.add(roof, net.mesh(material), detail)
  return group
}
