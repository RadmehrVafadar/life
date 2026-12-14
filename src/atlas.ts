import type { World } from './world.ts'
import type { Controls, Pose } from './controls.ts'
import { geo, places } from './geo.ts'
import { el, context2D } from './dom.ts'

export function atlas(world: World, controls: Controls, dialog: HTMLDialogElement) {
  const canvas = el<HTMLCanvasElement>('#map')
  const ctx = context2D(canvas)
  const bg = document.createElement('canvas')
  const g = context2D(bg)
  bg.width = 2250
  bg.height = 2200
  const city = world.city
  const [minX, minZ, maxX, maxZ] = city.bounds
  g.fillStyle = '#273239'
  g.fillRect(0, 0, bg.width, bg.height)
  g.scale(0.5, 0.5)
  g.translate(-minX, -minZ)
  function path(points: number[]) {
    g.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
  }
  function areas(rings: number[][], color: string) {
    g.fillStyle = color
    for (const p of rings) {
      g.beginPath()
      path(p)
      g.closePath()
      g.fill()
    }
  }
  areas(city.parks, '#3d604f')
  areas(city.water, '#174864')
  areas(
    city.buildings.map(([, p]) => p),
    '#414d55',
  )
  for (const [, k, w, p] of city.roads) {
    g.lineWidth = Math.max(w * 0.8, 3.4)
    g.strokeStyle =
      k === 'highway' ? '#9b9387' : k === 'major' ? '#9aa8ac' : k === 'minor' ? '#809198' : '#536269'
    g.beginPath()
    path(p)
    g.stroke()
  }
  let pose: Pose
  let cx = -480,
    cz = 285,
    zoom = 1,
    scale = 1,
    w = 1,
    h = 1
  const list = el('#stops')
  const hint = el('#map-hint')
  const originalHint = hint.textContent
  function teleport(i: number, point?: [number, number]) {
    if (controls.go(i, point)) dialog.close()
    else hint.textContent = 'No accessible street nearby. Tap a spot on land inside the map.'
  }
  const buttons = places.map(({ label, area }, i) => {
    const el = document.createElement('button')
    el.innerHTML = `<i>${i + 1}</i><span>${label}<small>${area}</small></span>`
    el.onclick = () => teleport(i)
    list.appendChild(el)
    return el
  })
  function render() {
    if (!dialog.open || !pose) return
    w = canvas.clientWidth
    h = canvas.clientHeight
    canvas.width = 2 * w
    canvas.height = 2 * h
    ctx.scale(2, 2)
    scale = Math.min(w / 2070, h / 2170) * zoom
    const tx = (x: number) => (x - cx) * scale + w / 2,
      tz = (z: number) => (z - cz) * scale + h / 2
    ctx.fillStyle = '#192227'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bg, tx(minX), tz(minZ), (maxX - minX) * scale, (maxZ - minZ) * scale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const [x, z, text] of [
      [-720, -660, 'DOWNTOWN'],
      [325, 270, 'OLD TOWN'],
      [-1600, 210, 'ENTERTAINMENT'],
      [-245, 1210, 'LAKE ONTARIO'],
    ] as const) {
      ctx.fillStyle = '#d8e2e1b8'
      ctx.font = '500 11px system-ui'
      ctx.fillText(text, tx(x), tz(z))
    }
    places.forEach((p, i) => {
      const x = tx(p.x),
        z = tz(p.z),
        active = Math.hypot(p.x - pose.x, p.z - pose.z) < 52
      buttons[i].classList.toggle('active', active)
      ctx.beginPath()
      ctx.arc(x, z, 11, 0, Math.PI * 2)
      ctx.fillStyle = active ? '#ffcc87' : '#f3eeea'
      ctx.strokeStyle = '#263238'
      ctx.lineWidth = 1.6
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#1f2c31'
      ctx.font = 'bold 12px system-ui'
      ctx.fillText(String(i + 1), x, z)
    })
    ctx.save()
    ctx.translate(tx(pose.x), tz(pose.z))
    ctx.rotate(-pose.yaw)
    ctx.beginPath()
    ctx.moveTo(0, -27)
    ctx.lineTo(-6, -14)
    ctx.lineTo(6, -14)
    ctx.closePath()
    ctx.fillStyle = '#ffcc87'
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = '#392812'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(0, 0, 14, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffcc87'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }
  const zoomBy = (ratio: number) => {
    zoom = Math.max(0.44, Math.min(9, zoom * ratio))
    render()
  }
  el('#plus').onclick = () => zoomBy(1.45)
  el('#minus').onclick = () => zoomBy(1 / 1.45)
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoomBy(e.deltaY > 0 ? 0.8 : 1.25)
  }
  let startX = 0,
    startY = 0,
    startCX = 0,
    startCZ = 0
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    startX = e.clientX
    startY = e.clientY
    startCX = cx
    startCZ = cz
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    cx = Math.min(maxX, Math.max(minX, startCX - (e.clientX - startX) / scale))
    cz = Math.min(maxZ, Math.max(minZ, startCZ - (e.clientY - startY) / scale))
    render()
  }
  canvas.onpointerup = (e) => {
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) return
    const point: [number, number] = [cx + (e.offsetX - w / 2) / scale, cz + (e.offsetY - h / 2) / scale]
    const i = places.findIndex((p) => Math.hypot(p.x - point[0], p.z - point[1]) * scale < 14)
    if (i >= 0) teleport(i)
    else teleport(0, point)
  }
  new ResizeObserver(render).observe(canvas)
  return (current: Pose) => {
    pose = current
    hint.textContent = originalHint
    cx = Math.abs(pose.x + 480) > 860 ? pose.x : -480
    cz = Math.abs(pose.z - 285) > 865 ? pose.z : 285
    const [lat, lon] = geo(pose.x, pose.z)
    const heading = ((((-pose.yaw * 180) / Math.PI) % 360) + 360) % 360
    el<HTMLAnchorElement>('#reference').href =
      `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}&heading=${heading.toFixed(1)}&pitch=6&fov=85`
    zoom = 1
    render()
  }
}
