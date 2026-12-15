import type { Pose } from './controls.ts'
import { extent, places, type City, type Point, type Road } from './geo.ts'
import { type Destination, sights } from './mapSearch.ts'
import type { MapView } from './mapView.ts'

const ink = '#142029'
const amber = '#ffcc87'
const mint = '#67ebd2'
type Context = CanvasRenderingContext2D
type Box = { x: number; y: number; w: number; h: number; place?: Destination }

const streets: Record<Road[1], string> = {
  path: '#54726c',
  lane: '#46565e',
  rail: '#707175',
  local: '#5b6d74',
  minor: '#83959a',
  major: '#a0afb0',
  highway: '#bb9d79',
}

function trace(path: Path2D, line: number[]) {
  path.moveTo(line[0], line[1])
  for (let i = 2; i < line.length; i += 2) path.lineTo(line[i], line[i + 1])
}

// Batch by material and grid cell. At street zoom, only a few cells need to be rasterized.
export function basemap(city: City) {
  const [left, top, right, bottom] = city.bounds
  const groups = new Map<
    string,
    Map<number, { path: Path2D; bounds: ReturnType<typeof extent>; size: number }>
  >()
  function add(layer: string, points: number[], size = 0) {
    const bounds = extent(points)
    const id = size + 100 * (Math.floor(bounds.x / 300) + 100 * Math.floor(bounds.z / 300))
    const cells = groups.get(layer) ?? new Map()
    groups.set(layer, cells)
    const cell = cells.get(id) ?? { path: new Path2D(), bounds, size }
    cells.set(id, cell)
    const b = cell.bounds
    b.left = Math.min(b.left, bounds.left)
    b.top = Math.min(b.top, bounds.top)
    b.right = Math.max(b.right, bounds.right)
    b.bottom = Math.max(b.bottom, bounds.bottom)
    trace(cell.path, points)
    if (!size) cell.path.closePath()
  }
  for (const ring of city.parks) add('#325b4d', ring)
  for (const ring of city.water) add('#123e56', ring)
  for (const [height, ring] of city.buildings)
    add(height > 85 ? '#475b67' : height > 25 ? '#3a4c57' : '#30424c', ring)
  for (const [, kind, width, points] of city.roads) add(kind, points, Math.round(width))

  return (ctx: Context, view: MapView) => {
    const { width, height, scale } = view
    const [l, t] = view.world(-12, -12)
    const [r, d] = view.world(width + 12, height + 12)
    ctx.fillStyle = ink
    ctx.fillRect(0, 0, width, height)
    ctx.save()
    ctx.translate(...view.screen(0, 0))
    ctx.scale(scale, scale)
    ctx.fillStyle = '#233139'
    ctx.fillRect(left, top, right - left, bottom - top)
    ctx.lineCap = ctx.lineJoin = 'round'
    function paint(layer: string) {
      const cells = groups.get(layer)
      if (!cells) return
      for (const { path, bounds: b, size } of cells.values()) {
        if (b.right < l || b.bottom < t || b.left > r || b.top > d) continue
        if (size) {
          ctx.lineWidth = Math.max(size * 0.8, 0.7 / scale)
          ctx.stroke(path)
        } else ctx.fill(path)
      }
    }
    for (const layer of groups.keys()) {
      if (!layer.startsWith('#')) continue
      ctx.fillStyle = layer
      paint(layer)
    }
    for (const [kind, colour] of Object.entries(streets)) {
      ctx.strokeStyle = colour
      if (kind === 'rail') ctx.setLineDash([6, 5])
      paint(kind)
      ctx.setLineDash([])
    }
    ctx.restore()
  }
}

export function trail(ctx: Context, view: MapView, points: Point[]) {
  ctx.beginPath()
  ctx.moveTo(...view.screen(...points[0]))
  for (let i = 1; i < points.length; i++) ctx.lineTo(...view.screen(...points[i]))
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = '#122831'
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.strokeStyle = mint
  ctx.lineWidth = 4
  ctx.stroke()
}

export function position(ctx: Context, view: MapView, pose: Pose) {
  ctx.save()
  ctx.translate(...view.screen(pose.x, pose.z))
  ctx.rotate(-pose.yaw)
  ctx.beginPath()
  ctx.moveTo(0, -13)
  ctx.lineTo(-9, 9)
  ctx.lineTo(0, 5)
  ctx.lineTo(9, 9)
  ctx.closePath()
  ctx.strokeStyle = ink
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.fillStyle = amber
  ctx.fill()
  ctx.restore()
}

const districts: [number, number, string][] = [
  [-450, 1280, 'LAKE ONTARIO'],
  [-700, -930, 'DOWNTOWN'],
  [410, 115, 'OLD TOWN'],
  [-1620, 320, 'ENTERTAINMENT'],
  [-2130, -1080, 'KENSINGTON'],
  [1100, -300, 'DISTILLERY'],
  [-2020, -1940, 'UNIVERSITY'],
  [840, -1700, 'CABBAGETOWN'],
]

export function labels(
  ctx: Context,
  view: MapView,
  roads: Road[],
  pose: Pose,
  pin?: Destination,
  route?: Point[],
) {
  const { width: w, height: h, scale } = view
  const boxes: Box[] = []
  function reserve(x: number, y: number, width: number, height: number, place?: Destination) {
    const halfW = width / 2,
      halfH = height / 2
    if (x - halfW < 4 || x + halfW > w - 4 || y - halfH < 4 || y + halfH > h - 4) return false
    if (boxes.some((b) => Math.abs(x - b.x) < b.w + halfW && Math.abs(y - b.y) < b.h + halfH)) return false
    boxes.push({ x, y, w: halfW, h: halfH, place })
    return true
  }
  boxes.push(
    { x: w - 92, y: h - 29, w: 92, h: 29 },
    { x: 50, y: h - 23, w: 50, h: 23 },
    { x: 22, y: 26, w: 22, h: 26 },
  )
  const [px, py] = view.screen(pose.x, pose.z)
  const viewer: Box = { x: px, y: py, w: 12, h: 12 }
  boxes.push(viewer)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = ink
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  function text(label: string, x: number, y: number, color: string) {
    ctx.strokeText(label, x, y)
    ctx.fillStyle = color
    ctx.fillText(label, x, y)
  }

  const visible: { x: number; y: number; radius: number; place: Destination }[] = []
  const markers = pin ? [pin, ...sights.filter((p) => p !== pin)] : sights
  for (const p of markers) {
    const [x, y] = view.screen(p.x, p.z)
    const n = places.indexOf(p)
    const selected = p === pin
    const radius = selected ? 11 : n >= 0 ? (scale < 0.19 ? 9 : 11) : 5
    if (Math.hypot(p.x - pose.x, p.z - pose.z) < 10 && Math.hypot(x - px, y - py) < 12) {
      if (viewer.place) continue
      viewer.place = p
      visible.push({ x: px, y: py, radius: 12, place: p })
      continue
    }
    if (selected) boxes.push({ x, y, w: 14, h: 14, place: p })
    else if (!reserve(x, y, radius * 2 + 4, radius * 2 + 4, p)) continue
    visible.push({ x, y, radius, place: p })
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, 2 * Math.PI)
    ctx.fillStyle = selected ? mint : n >= 0 ? '#fff6e8' : amber
    ctx.strokeStyle = ink
    ctx.stroke()
    ctx.fill()
    ctx.fillStyle = ink
    if (n >= 0) {
      ctx.font = 'bold 12px "Segoe UI", sans-serif'
      ctx.fillText(String(n + 1), x, y + 0.5)
    } else if (selected) {
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  // Keep text off the walking line, including diagonal approaches to a pin.
  if (route) {
    let [a, b] = view.screen(...route[0])
    for (let i = 1; i < route.length; i++) {
      const [x, y] = view.screen(...route[i])
      const steps = Math.ceil(Math.hypot(x - a, y - b) / 8)
      for (let j = 0; j < steps; j++) {
        const u = a + ((x - a) * j) / steps,
          v = b + ((y - b) * j) / steps
        if (u >= 0 && u < w && v >= 0 && v < h) boxes.push({ x: u, y: v, w: 4, h: 4 })
      }
      a = x
      b = y
    }
  }
  for (const { x, y, radius: r, place: p } of visible) {
    if (p !== pin && scale < (places.includes(p) ? 0.12 : 0.24)) continue
    ctx.font = '600 13px "Segoe UI", sans-serif'
    const length = ctx.measureText(p.label).width + 8
    const offset = length / 2 + r + 3
    for (const [u, v] of [
      [x + offset, y],
      [x - offset, y],
      [x, y - r - 13],
      [x, y + r + 13],
    ]) {
      if (!reserve(u, v, length, 20, p)) continue
      text(p.label, u, v, p === pin ? mint : places.includes(p) && p !== viewer.place ? '#fff9ed' : amber)
      break
    }
  }
  if (scale < 0.5) {
    ctx.font = '600 11px "Segoe UI", sans-serif'
    ctx.letterSpacing = '1.6px'
    for (const [x, z, name] of districts) {
      const [u, v] = view.screen(x, z)
      if (reserve(u, v, ctx.measureText(name).width + 12, 23)) text(name, u, v, '#a8c3cc')
    }
    ctx.letterSpacing = '0px'
  }
  // Reuse the direction of the longest visible block for each street name.
  if (scale >= 0.16) {
    const blocks = new Map<string, number[]>()
    for (const [name, kind, , line] of roads) {
      if (kind !== 'major' && !(kind === 'minor' && scale >= 0.32) && !(kind === 'local' && scale >= 0.65))
        continue
      for (let i = 2; i < line.length; i += 2) {
        const [a, b] = view.screen(line[i - 2], line[i - 1])
        const [c, d] = view.screen(line[i], line[i + 1])
        const x = (a + c) / 2,
          y = (b + d) / 2
        if (x < 0 || x > w || y < 0 || y > h) continue
        const length = Math.hypot(c - a, d - b)
        if (length < (blocks.get(name)?.[0] ?? Math.min(64, scale * 90))) continue
        blocks.set(name, [length, x, y, Math.atan2(d - b, c - a)])
      }
    }
    ctx.font = '500 11px "Segoe UI", sans-serif'
    for (const [name, [, x, y, angle]] of blocks) {
      const length = ctx.measureText(name).width + 14
      if (!reserve(x, y, Math.abs(Math.cos(angle)) * length + 16, Math.abs(Math.sin(angle)) * length + 16))
        continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.abs(angle) > Math.PI / 2 ? angle + Math.PI : angle)
      text(name, 0, 0, '#d2dfe3')
      ctx.restore()
    }
  }
  position(ctx, view, pose)
  return (x: number, y: number) =>
    boxes.find((b) => b.place && Math.abs(x - b.x) < b.w + 2 && Math.abs(y - b.y) < b.h + 2)?.place
}
