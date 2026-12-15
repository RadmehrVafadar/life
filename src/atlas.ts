import type { World } from './world.ts'
import type { Controls, Pose } from './controls.ts'
import { geo, nearestStreet, places, type Point } from './geo.ts'
import { el, context2D } from './dom.ts'
import { basemap, labels, position, trail } from './cartography.ts'
import { type Destination, directory, metres, sights } from './mapSearch.ts'
import { MapView, mapGestures } from './mapView.ts'
import { createRouter } from './routing.ts'

const distance = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z)
const arrival = 10
function lengthOf(path: Point[]) {
  let sum = 0
  for (let i = 1; i < path.length; i++) {
    sum += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
  }
  return sum
}

export function atlas(
  world: World,
  controls: Controls,
  dialog: HTMLDialogElement,
  notify: (message: string) => void,
) {
  const { city, walk } = world
  const canvas = el<HTMLCanvasElement>('#map')
  const ctx = context2D(canvas)
  const view = new MapView(city.bounds)
  const list = el('#stops')
  const search = el<HTMLInputElement>('#map-search')
  const hint = el('#map-hint')
  const originalHint = hint.textContent
  const pin = el('#pin')
  const directions = el<HTMLButtonElement>('#directions')
  const go = el<HTMLButtonElement>('#go')
  const ruler = el('#map-scale')
  const inset = el('#navigation')
  const mini = context2D(el<HTMLCanvasElement>('#mini'))
  const small = new MapView(city.bounds)
  small.width = small.height = 104
  small.scale = 0.61
  mini.scale(2, 2)

  // The scene and the XR tour can run without ever building a map or routing graph.
  let base: ReturnType<typeof basemap>
  let find: ReturnType<typeof directory>
  let route: ReturnType<typeof createRouter>
  let hit: ReturnType<typeof labels>
  let pose: Pose
  let results: Destination[] = []
  let selected: Destination | undefined
  let preview: Point[] | undefined
  let active: Destination | undefined
  let path: Point[] | undefined
  let lastFix: Pose
  let lastPose: Pose | undefined
  let lastDraw = -1

  function render() {
    if (!dialog.open || !pose) return
    const { width, height, scale } = view
    if (canvas.width !== width * 2 || canvas.height !== height * 2) {
      canvas.width = width * 2
      canvas.height = height * 2
    }
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    base(ctx, view)
    if (preview) trail(ctx, view, preview)
    hit = labels(ctx, view, city.roads, pose, selected, preview)
    const metresAcross = [10, 20, 50, 100, 200, 500, 1000, 2000].filter((n) => n * scale <= 80).at(-1) ?? 10
    ruler.style.width = `${metresAcross * scale}px`
    ruler.textContent = metres(metresAcross)
  }

  function frame() {
    view.width = canvas.clientWidth
    view.height = canvas.clientHeight
    if (selected) {
      const points = preview ?? [
        [pose.x, pose.z],
        [selected.x, selected.z],
      ]
      const xs = points.map((p) => p[0]),
        zs = points.map((p) => p[1])
      view.fit(
        [Math.min(...xs) - 100, Math.min(...zs) - 100, Math.max(...xs) + 100, Math.max(...zs) + 100],
        Math.min(52, view.height / 6),
      )
    } else {
      view.fit([-1510, -640, 470, 1320])
      const [x, y] = view.screen(pose.x, pose.z)
      if (x < 32 || y < 32 || x > view.width - 32 || y > view.height - 32) view.center(pose.x, pose.z)
    }
    render()
  }

  function select(place?: Destination, resetView = false) {
    selected = undefined
    preview = undefined
    hint.textContent = originalHint
    hint.classList.remove('warning')
    if (place) {
      const landing = walk.nearest(place.x, place.z)
      if (!landing) {
        hint.textContent = 'No landing nearby. Choose a point on land.'
        hint.classList.add('warning')
      } else {
        const [x, z] = landing
        selected = x === place.x && z === place.z ? place : { ...place, x, z }
        const near = distance(pose, selected) <= arrival
        if (!near) {
          route ??= createRouter(city.roads, city.water)
          preview = route([pose.x, pose.z], landing)
        }
        el('#pin-title').textContent = selected.label
        el('#pin-detail').textContent = near
          ? 'You’re here'
          : preview
            ? `About ${metres(lengthOf(preview))} on foot`
            : 'No walking route here'
        directions.hidden = !preview && selected !== active
        el('span', directions).textContent = selected === active ? 'End route' : 'Follow route'
      }
    }
    pin.hidden = !selected
    for (const [i, button] of list.querySelectorAll('button').entries()) {
      button.setAttribute('aria-pressed', String(!!selected && results[i] === place))
    }
    if (resetView || selected) frame()
    else render()
  }

  function showList() {
    const query = search.value.trim()
    if (query) find ??= directory(city.roads, world.signs)
    results = query ? find(query, pose.x, pose.z) : sights
    list.replaceChildren()
    const heading = (name: string) => {
      const title = document.createElement('h3')
      title.textContent = name
      if (results.length) {
        const direct = document.createElement('span')
        direct.textContent = 'Direct distance'
        title.append(direct)
      }
      list.appendChild(title)
    }
    heading(query ? (results.length ? 'Search results' : 'No matching places') : 'Tour stops')
    results.forEach((place, i) => {
      if (!query && i === places.length) heading('More places')
      const row = document.createElement('button')
      const marker = document.createElement('i')
      const index = places.indexOf(place)
      if (index >= 0) marker.textContent = String(index + 1)
      const name = document.createElement('b')
      name.textContent = place.label
      const detail = document.createElement('small')
      const d = distance(pose, place)
      detail.textContent = place.area
      const span = document.createElement('span')
      span.append(name, detail)
      const value = document.createElement('small')
      value.textContent = d < arrival ? 'Here' : metres(d)
      row.classList.toggle('active', d < arrival)
      row.setAttribute('aria-pressed', String(place === selected))
      row.append(marker, span, value)
      row.onclick = () => select(place)
      list.appendChild(row)
    })
    list.scrollTop = 0
  }
  search.oninput = () => {
    if (selected || hint.classList.contains('warning')) select()
    showList()
  }
  search.onkeydown = (e) => {
    if (e.key === 'Enter' && results.length) {
      e.preventDefault()
      select(results[0])
      go.focus()
    }
  }
  dialog.oncancel = (e) => {
    if (selected) {
      e.preventDefault()
      select()
    }
  }
  el('#unpin').onclick = () => select()
  function stop() {
    active = path = undefined
    inset.hidden = true
  }
  go.onclick = () => {
    if (selected && controls.go(selected)) {
      stop()
      dialog.close()
    }
  }
  el('#end-route').onclick = stop
  directions.onclick = () => {
    if (active === selected) {
      stop()
      select()
    } else if (selected && preview) {
      active = selected
      path = preview
      lastFix = pose
      lastPose = undefined
      lastDraw = -1
      el('#route-map b').textContent = active.label
      dialog.close()
    }
  }
  function update(current: Pose, time: number) {
    if (!active || dialog.open || time - lastDraw < 0.1) return
    if (
      lastPose &&
      current.x === lastPose.x &&
      current.z === lastPose.z &&
      current.yaw === lastPose.yaw &&
      current.flying === lastPose.flying
    )
      return
    lastDraw = time
    lastPose = current
    if (distance(active, current) <= arrival && !current.flying) {
      notify(`Arrived at ${active.label}`)
      stop()
      return
    }
    if (distance(current, lastFix) > 6) {
      path = route([current.x, current.z], [active.x, active.z])
      lastFix = current
    }
    inset.hidden = false
    el('#route-map small').textContent = path ? `${metres(lengthOf(path))} left` : 'Off route'
    small.center(current.x, current.z)
    base(mini, small)
    if (path) trail(mini, small, path)
    position(mini, small, current)
  }

  el('#plus').onclick = () => {
    view.transform(1.5)
    render()
  }
  el('#minus').onclick = () => {
    view.transform(1 / 1.5)
    render()
  }
  el('#fit').onclick = () => {
    view.fit()
    render()
  }
  el('#locate').onclick = () => {
    view.center(pose.x, pose.z)
    view.scale = Math.max(0.65, view.scale)
    render()
  }
  mapGestures(canvas, view, render, (a, b) => {
    const [x, z] = view.world(a, b)
    select(
      hit(a, b) ?? {
        label: nearestStreet(city.roads, x, z),
        area: 'Dropped pin',
        x,
        z,
        yaw: (-pose.yaw * 180) / Math.PI,
        pitch: 3,
      },
    )
  })
  new ResizeObserver(() => {
    if (dialog.open && (view.width !== canvas.clientWidth || view.height !== canvas.clientHeight)) frame()
  }).observe(canvas)
  function open(current: Pose) {
    pose = current
    base ??= basemap(city)
    search.value = ''
    const [lat, lon] = geo(pose.x, pose.z)
    const heading = ((((-pose.yaw * 180) / Math.PI) % 360) + 360) % 360
    el<HTMLAnchorElement>('#reference').href =
      `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}&heading=${heading.toFixed(1)}&pitch=6&fov=85`
    showList()
    select(active, true)
  }
  return { open, update }
}
