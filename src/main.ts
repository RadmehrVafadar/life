import * as T from 'three'
import { atlas } from './atlas.ts'
import { sights } from './mapSearch.ts'
import { control } from './controls.ts'
import { timeLabel } from './day.ts'
import { createFilm } from './film.ts'
import { streetReflections } from './reflections.ts'
import { nearestStreet, places } from './geo.ts'
import { soundscape } from './sound.ts'
import { loadWorld } from './world.ts'

import { el, onTap } from './dom.ts'
const loading = el('#loading')
const canvas = el<HTMLCanvasElement>('#street')
const bar = el<HTMLProgressElement>('progress')
const button = (name: string) => el<HTMLButtonElement>(`#${name}`)
function fail(message: string) {
  loading.hidden = false
  const p = el('#loading p')
  p.className = 'error'
  p.textContent = message
  bar.hidden = true
  button('retry').hidden = false
  button('retry').onclick = () => location.reload()
}
async function start() {
  const mobile =
    /Quest|Android|iPhone|iPad/.test(navigator.userAgent) || matchMedia('(pointer:coarse)').matches
  const hasVR = (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) ?? false
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.info.autoReset = false
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    fail('Graphics were interrupted. Reload to return to Toronto.')
  })
  const camera = new T.PerspectiveCamera(58, 1, 0.09, 5300)
  bar.value = 33
  const world = await loadWorld(renderer)
  const controls = control(renderer, camera, world)
  const draw = createFilm(renderer, world.scene, camera, world.state)
  const reflect = streetReflections(renderer, world.scene, world.state)
  const sound = soundscape(world.signals)
  const hud = el('.hud'),
    map = el<HTMLDialogElement>('#atlas'),
    help = el<HTMLDialogElement>('#guidance')
  const solar = el<HTMLInputElement>('#solar'),
    clockFace = el('#time-hud')
  const timeText = el('#time-hud time'),
    timeControl = el('#solar-label time')
  let clockHide = 0
  function showTime() {
    const hour = world.clock.hour
    const label = timeLabel(hour)
    solar.value = String(Math.min(1439, Math.round(hour * 60)))
    solar.setAttribute('aria-valuetext', label)
    timeText.textContent = timeControl.textContent = label
  }
  solar.oninput = () => {
    world.clock.set(Number(solar.value) / 60)
    showTime()
  }
  let lastHour = world.clock.hour
  showTime()
  const hint = el('#hint'),
    note = el('#notice'),
    quality = el<HTMLSelectElement>('#quality')
  const travel = button('travel'),
    compass = el('#rotor')
  const touch = matchMedia('(pointer:coarse)').matches
  let pose = controls.update(0)
  const construction = el<HTMLInputElement>('#construction')
  construction.checked = true
  construction.onchange = () => {
    world.setConstruction(construction.checked)
    reflect.setHeritage(!construction.checked)
    if (!pose.flying && world.walk.blocked(pose.x, pose.z)) {
      controls.clearObstacle()
    }
  }
  let timer = 0,
    toast = 0
  let fps = 0,
    elapsed = 0,
    prev = 0,
    frameCount = 0,
    cost = 0,
    slow = 0
  let wasFlying = false,
    autoLow = mobile || hasVR,
    scale = 1,
    ready = false
  let lastStreet = 0,
    wasImmersive = false
  let low = autoLow
  function resize() {
    if (renderer.xr.isPresenting) return
    const aspect = innerWidth / innerHeight
    camera.aspect = aspect
    camera.fov = aspect < 0.85 ? Math.min(88, 64 / aspect) : 64
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        low ? 1.1 : 1.6,
        Math.sqrt((low ? 1240000 : 2560000) / (innerWidth * innerHeight)),
      ) * scale,
    )
    renderer.setSize(innerWidth, innerHeight)
  }
  function updateQuality() {
    low = renderer.xr.isPresenting || quality.value === 'low' || (quality.value === 'auto' && autoLow)
    resize()
  }
  window.addEventListener('resize', resize)
  quality.onchange = () => {
    autoLow = mobile || hasVR
    slow = 0
    scale = 1
    updateQuality()
  }
  updateQuality()
  const notify = (text: string) => {
    note.textContent = text
    note.hidden = false
    clearTimeout(toast)
    toast = window.setTimeout(() => {
      note.hidden = true
    }, 4800)
  }
  function hints() {
    hint.classList.remove('gone')
    clearTimeout(timer)
    timer = window.setTimeout(() => hint.classList.add('gone'), 9000)
  }
  const guide = atlas(world, controls, map, notify)
  function modal(dialog: HTMLDialogElement) {
    controls.pause(true)
    dialog.showModal()
    if (dialog === map) guide.open(pose)
  }
  onTap(button('location'), () => modal(map))
  onTap(button('atlas-button'), () => modal(map))
  onTap(button('route-map'), () => modal(map))
  onTap(button('help'), () => modal(help))
  for (const dialog of [help, map]) {
    el<HTMLButtonElement>('[data-close]', dialog).onclick = () => dialog.close()
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close()
    }
    dialog.onclose = () => {
      controls.pause(false)
      lastStreet = -10
      canvas.focus({ preventScroll: true })
    }
  }
  onTap(travel, () => {
    controls.toggle()
    travel.blur()
  })
  onTap(button('compass'), controls.reset)
  onTap(button('sound'), async () => {
    const on = await sound.toggle()
    button('sound').setAttribute('aria-pressed', String(on))
    el('#waves').setAttribute('d', on ? 'M16 9q3 3 0 6M19 6q6 6 0 12' : 'm16 10 5 5m0-5-5 5')
  })
  const vr = button('vr')
  vr.hidden = !hasVR
  vr.onclick = async () => {
    vr.disabled = true
    try {
      await controls.enterXR()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Unable to start VR. Check your headset permissions.')
    } finally {
      vr.disabled = false
    }
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || pose.immersive) return
    if (e.target instanceof HTMLInputElement && map.open) return
    if (e.code === 'KeyM' && !help.open) {
      map.open ? map.close() : modal(map)
      return
    }
    if (map.open || help.open) return
    if (e.code === 'KeyH') document.body.classList.toggle('clean')
    if (e.code === 'Escape') document.body.classList.remove('clean')
    if (e.code === 'Slash') modal(help)
  })
  canvas.addEventListener('pointerdown', () => {
    hint.classList.add('gone')
    document.body.classList.remove('clean')
  })
  function labels() {
    guide.update(pose, elapsed)
    const { hour, dragging } = world.clock
    if (hour !== lastHour) {
      lastHour = hour
      showTime()
      if (!help.open) clockHide = elapsed + 1.7
    }
    clockFace.hidden = !dragging && elapsed >= clockHide
    if (wasFlying !== pose.flying) {
      wasFlying = pose.flying
      const title = wasFlying ? 'Land' : 'Fly'
      travel.setAttribute('aria-label', title)
      travel.setAttribute('aria-pressed', String(wasFlying))
      el('span', travel).textContent = title
      el<SVGUseElement>('use', travel).setAttribute('href', wasFlying ? '#walk' : '#plane')
      el('#height').hidden = !wasFlying
      el('#elevation').hidden = !wasFlying || !touch
      el('#flight-keys').innerHTML = wasFlying
        ? '<kbd>E</kbd> Up <kbd>Q</kbd> Down <kbd>F</kbd> Land'
        : '<kbd>F</kbd> Fly'
      hints()
    }
    compass.style.transform = `rotate(${pose.yaw}rad)`
    if (wasFlying) el('#height').textContent = `${Math.round(pose.height)} m`
    if (elapsed - lastStreet > 0.6 || !lastStreet) {
      lastStreet = elapsed
      const { x, z } = pose
      const nearby = sights.find((p) => Math.hypot(x - p.x, z - p.z) < 30)
      el('#street-name').textContent =
        nearby === places[0]
          ? 'Front St E & Church St'
          : (nearby?.label ?? nearestStreet(world.city.roads, x, z))
    }
  }
  // Diagnostic mode reports the actual drawing workload, including extra passes.
  const stats = new URLSearchParams(location.search).has('stats')
  const meter = document.createElement('output')
  if (stats) {
    meter.style.cssText =
      'position:fixed;z-index:7;top:110px;left:20px;color:white;background:#111b;padding:10px;font:13px monospace;pointer-events:none'
    document.body.append(meter)
  }
  function render(time: number, frame?: XRFrame) {
    const wall = prev ? Math.max(0, time - prev) : 0
    const dt = Math.min(wall / 1000, 0.06)
    prev = time
    if (document.hidden && !frame) return
    if (renderer.xr.isPresenting !== wasImmersive) {
      wasImmersive = renderer.xr.isPresenting
      updateQuality()
      frameCount = cost = slow = 0
    }
    elapsed += dt
    pose = controls.update(dt, frame)
    world.step(elapsed, pose.x, pose.z, pose.height, low)
    sound.step(pose, elapsed)
    renderer.info.reset()
    reflect(elapsed, pose.x, pose.z, pose.height, world.clock.dragging)
    draw(low)
    if (!pose.immersive) labels()
    if (!ready) {
      ready = true
      bar.value = 100
      requestAnimationFrame(() => {
        loading.hidden = true
        hud.hidden = false
        hints()
      })
    }
    if (wall > 0 && wall < 300 && elapsed > 1.5) {
      frameCount++
      cost += wall
      if (frameCount >= 48) {
        fps = (frameCount * 1000) / cost
        if (!wasImmersive && quality.value === 'auto') {
          slow = fps < 39 ? slow + 1 : 0
          if (slow >= 2) {
            if (!low) {
              autoLow = true
              updateQuality()
            } else if (scale > 0.71) {
              scale *= 0.84
              resize()
            }
            slow = 0
          }
        }
        if (wasImmersive) renderer.xr.setFoveation(fps < 65 ? 0.92 : 0.65)
        frameCount = cost = 0
      }
    }
    if (stats && frameCount % 8 === 0)
      meter.textContent = JSON.stringify({
        fps: Math.round(fps),
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
        x: +pose.x.toFixed(1),
        z: +pose.z.toFixed(1),
        y: +pose.height.toFixed(1),
        low,
        geometries: renderer.info.memory.geometries,
        scaffold: world.scene.getObjectByName('Gooderham restoration, August 2026')?.visible,
        hour: +world.clock.hour.toFixed(3),
        yaw: +pose.yaw.toFixed(3),
        sun: +world.state.uniforms.uSun.value.y.toFixed(4),
      })
  }
  bar.value = 83
  world.step(0, pose.x, pose.z, pose.height, low)
  renderer.setAnimationLoop(render)
}
start().catch((e) => {
  console.error(e)
  fail(e instanceof Error ? e.message : 'Unable to load Toronto. Check WebGL 2 support.')
})
