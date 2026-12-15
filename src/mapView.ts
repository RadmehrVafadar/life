import type { City, Point } from './geo.ts'

// Canvas coordinates are CSS pixels. The backing resolution never changes a hit test.
export class MapView {
  width = 1
  height = 1
  x = 0
  z = 0
  scale = 1
  bounds: City['bounds']

  constructor(bounds: City['bounds']) {
    this.bounds = bounds
  }

  screen(x: number, z: number): Point {
    return [(x - this.x) * this.scale + this.width / 2, (z - this.z) * this.scale + this.height / 2]
  }

  world(x: number, y: number): Point {
    return [this.x + (x - this.width / 2) / this.scale, this.z + (y - this.height / 2) / this.scale]
  }

  center(x: number, z: number) {
    const [left, top, right, bottom] = this.bounds
    this.x = Math.min(right, Math.max(left, x))
    this.z = Math.min(bottom, Math.max(top, z))
  }

  fit([left, top, right, bottom] = this.bounds, padding = 10) {
    this.center((left + right) / 2, (top + bottom) / 2)
    this.scale = Math.min(
      Math.max(1, this.width - padding * 2) / Math.max(1, right - left),
      Math.max(1, this.height - padding * 2) / Math.max(1, bottom - top),
    )
  }

  // Keep the world point beneath the mouse or between two fingers under the gesture.
  transform(factor: number, x = this.width / 2, y = this.height / 2, dx = 0, dy = 0) {
    const [a, b] = this.world(x - dx, y - dy)
    const [l, t, r, d] = this.bounds
    const min = Math.min((this.width - 20) / (r - l), (this.height - 20) / (d - t))
    this.scale = Math.min(5, Math.max(min, this.scale * factor))
    const [c, e] = this.world(x, y)
    this.center(this.x + a - c, this.z + b - e)
  }
}

export function mapGestures(
  canvas: HTMLCanvasElement,
  view: MapView,
  draw: () => void,
  pick: (x: number, y: number) => void,
) {
  const fingers = new Map<number, Point>()
  let tap: Point | undefined
  canvas.onwheel = (event) => {
    event.preventDefault()
    view.transform(event.deltaY > 0 ? 0.8 : 1.25, event.offsetX, event.offsetY)
    draw()
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || fingers.size === 2) return
    canvas.setPointerCapture(e.pointerId)
    const point: Point = [e.offsetX, e.offsetY]
    fingers.set(e.pointerId, point)
    tap = fingers.size === 1 ? point : undefined
  }
  canvas.onpointermove = (e) => {
    const previous = fingers.get(e.pointerId)
    if (!previous) return
    const x = e.offsetX,
      y = e.offsetY
    if (tap && Math.hypot(x - tap[0], y - tap[1]) <= 5) return
    tap = undefined
    fingers.delete(e.pointerId)
    const other = fingers.values().next().value
    const dx = x - previous[0],
      dy = y - previous[1]
    if (other) {
      const [a, b] = other
      const distance = (u: number, v: number) => Math.max(10, Math.hypot(a - u, b - v))
      view.transform(distance(x, y) / distance(...previous), (a + x) / 2, (b + y) / 2, dx / 2, dy / 2)
    } else view.transform(1, x, y, dx, dy)
    fingers.set(e.pointerId, [x, y])
    draw()
  }
  canvas.onpointerup = (e) => {
    if (!fingers.delete(e.pointerId)) return
    if (tap && Math.hypot(e.offsetX - tap[0], e.offsetY - tap[1]) <= 5) pick(e.offsetX, e.offsetY)
    tap = undefined
  }
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (fingers.delete(e.pointerId)) tap = undefined
  }
}
