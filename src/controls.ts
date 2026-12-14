import * as T from 'three'
import { places, type Point } from './geo.ts'
import { Thumbsticks, eyeHeight, movement, radians, rotateOffset } from './movement.ts'
import type { World } from './world.ts'
import { skyDrag } from './skyDrag.ts'
import { el } from './dom.ts'

export function control(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, world: World) {
  const rig = new T.Group()
  rig.add(camera)
  world.scene.add(rig)
  camera.rotation.order = 'YXZ'
  renderer.xr.enabled = true
  renderer.xr.setReferenceSpaceType('local-floor')
  renderer.xr.setFramebufferScaleFactor(0.82)
  renderer.xr.setFoveation(0.65)
  const sticks = new Thumbsticks()
  const sky = skyDrag(world.scene, camera, world.clock)
  const keys = new Set<string>()
  const canvas = renderer.domElement
  const clamp = T.MathUtils.clamp
  const [left, top, right, bottom] = world.city.bounds
  let flying = false,
    yaw = 0,
    pitch = 0,
    lift = 0,
    stop = 0,
    paused = false,
    immersive = false,
    recenter = false
  let x = 0,
    z = 0,
    headYaw = 0
  let trackedX = 0,
    trackedZ = 0
  let takeoff: Point = [0, 0]
  let stickX = 0,
    stickY = 0
  let altitude = 0
  let stride = 0
  let touchId = -1,
    dragId = -1
  let touchX = 0,
    touchY = 0,
    dragX = 0,
    dragY = 0
  const thumb = el('#stick')
  const nub = thumb.firstElementChild as HTMLElement
  const clear = () => {
    sky.end()
    keys.clear()
    stickX = stickY = altitude = 0
    dragId = touchId = -1
    thumb.classList.remove('touching')
    nub.style.transform = ''
  }
  function go(index: number, point?: Point) {
    const p = places[index]
    const target = world.walk.nearest(...(point ?? ([p.x, p.z] as Point)))
    if (!target) return false
    ;[x, z] = target
    if (!point) {
      yaw = -p.yaw * radians
      pitch = p.pitch * radians
      stop = index
      recenter = immersive
    }
    flying = false
    lift = 0
    clear()
    return true
  }
  function toggle(offsetX = 0, offsetZ = 0) {
    if (flying) {
      // Over the open harbour there may be no land in the search radius.
      const safe = world.walk.nearest(x + offsetX, z + offsetZ) ?? takeoff
      x = safe[0] - offsetX
      z = safe[1] - offsetZ
      lift = 0
    } else takeoff = world.walk.nearest(x + offsetX, z + offsetZ) ?? [places[stop].x, places[stop].z]
    flying = !flying
  }
  function look(dx: number, dy: number) {
    yaw -= dx * 0.0034
    pitch = clamp(pitch - dy * 0.0034, -1.54, 1.54)
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (paused || immersive || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    if (
      e.pointerType === 'touch' &&
      e.clientX < innerWidth * 0.4 &&
      e.clientY > innerHeight * 0.38 &&
      touchId === -1
    ) {
      touchId = e.pointerId
      touchX = e.clientX
      touchY = e.clientY
      thumb.style.left = `${touchX}px`
      thumb.style.top = `${touchY}px`
      thumb.classList.add('touching')
    } else {
      sky.start(e.clientX, e.clientY)
      dragId = e.pointerId
      dragX = e.clientX
      dragY = e.clientY
    }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (paused || immersive) return
    if (e.pointerId === touchId) {
      const dx = e.clientX - touchX,
        dy = e.clientY - touchY
      const length = Math.max(46, Math.hypot(dx, dy))
      stickX = dx / length
      stickY = -dy / length
      nub.style.transform = `translate(${stickX * 33}px,${-stickY * 33}px)`
    } else if (document.pointerLockElement === canvas) sky.drag(e.movementX, e.movementY, look)
    else if (e.pointerId === dragId) {
      sky.drag(e.clientX - dragX, e.clientY - dragY, look)
      dragX = e.clientX
      dragY = e.clientY
    }
  })
  canvas.addEventListener('dblclick', () => {
    if (!immersive && !paused && matchMedia('(pointer:fine)').matches)
      canvas.requestPointerLock()?.catch(() => {})
  })
  canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === touchId) {
      stickX = stickY = 0
      touchId = -1
      thumb.classList.remove('touching')
      nub.style.transform = ''
    }
    if (e.pointerId === dragId) {
      dragId = -1
      sky.end()
    }
  })
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId === dragId) {
      dragId = -1
      sky.end()
    }
  })
  document.addEventListener('pointerlockchange', clear)
  for (const el of document.querySelectorAll<HTMLElement>('[data-lift]')) {
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId)
      altitude = Number(el.dataset.lift)
    }
    el.onlostpointercapture = () => {
      altitude = 0
    }
  }
  window.addEventListener('blur', clear)
  window.addEventListener('keydown', (e) => {
    if (paused || immersive || e.metaKey || e.altKey || e.ctrlKey) return
    if (e.code === 'KeyF' && !e.repeat) toggle()
    if (e.code === 'KeyR' && !e.repeat) go(stop)
    if (e.code === 'BracketLeft' || e.code === 'BracketRight')
      world.clock.shift(e.code === 'BracketLeft' ? -0.25 : 0.25)
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  renderer.xr.addEventListener('sessionend', () => {
    x += trackedX
    z += trackedZ
    trackedX = trackedZ = 0
    immersive = false
    recenter = false
    yaw += headYaw
    headYaw = 0
    rig.rotation.set(0, 0, 0)
    rig.position.set(0, 0, 0)
    camera.matrixAutoUpdate = true
    camera.updateProjectionMatrix()
    document.body.classList.remove('immersive')
    clear()
  })
  async function enterXR() {
    if (!navigator.xr) throw new Error('Open this page in Meta Quest Browser to enter VR.')
    const session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'],
      optionalFeatures: ['bounded-floor', 'high-refresh-rate'],
    })
    try {
      clear()
      await renderer.xr.setSession(session)
      immersive = true
      recenter = true
      document.body.classList.add('immersive')
      if (session.supportedFrameRates?.includes(72)) session.updateTargetFrameRate(72).catch(() => {})
    } catch (err) {
      await session.end()
      throw err
    }
  }
  const orientation = new T.Quaternion()
  const forward = new T.Vector3()
  const pressed = (key: string) => Number(keys.has(key))
  function update(dt: number, frame?: XRFrame) {
    let headX = 0,
      headZ = 0
    let leftPad: Gamepad | undefined, rightPad: Gamepad | undefined
    if (immersive && frame) {
      const ref = renderer.xr.getReferenceSpace()
      const pose = ref ? frame.getViewerPose(ref) : null
      if (pose) {
        headX = pose.transform.position.x
        headZ = pose.transform.position.z
        const q = pose.transform.orientation
        orientation.set(q.x, q.y, q.z, q.w)
        forward.set(0, 0, -1).applyQuaternion(orientation)
        headYaw = Math.atan2(-forward.x, -forward.z)
      }
      for (const source of frame.session.inputSources) {
        if (!source.gamepad) continue
        if (source.handedness === 'left') leftPad = source.gamepad
        if (source.handedness === 'right') rightPad = source.gamepad
      }
    }
    const xr = sticks.sample(leftPad, rightPad)
    if (xr.next) go((stop + 1) % places.length)
    if (recenter && frame) {
      yaw -= headYaw
      const [a, b] = rotateOffset(headX, headZ, yaw)
      x -= a
      z -= b
      recenter = false
    }
    const [ox, oz] = rotateOffset(headX, headZ, yaw)
    if (xr.turn) {
      yaw += xr.turn
      const [u, v] = rotateOffset(headX, headZ, yaw)
      x += ox - u
      z += oz - v
    }
    if (!paused && !immersive) {
      yaw += (pressed('ArrowLeft') - pressed('ArrowRight')) * dt * 1.72
      pitch = clamp(pitch + (pressed('ArrowUp') - pressed('ArrowDown')) * dt * 1.32, -1.54, 1.54)
    }
    const [offsetX, offsetZ] = rotateOffset(headX, headZ, yaw)
    if (immersive) {
      trackedX = offsetX
      trackedZ = offsetZ
    }
    if (xr.toggle && !xr.next) toggle(offsetX, offsetZ)
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || xr.boost
    const speed = flying
      ? boost
        ? immersive
          ? 24
          : 83
        : immersive
          ? 6
          : 17
      : boost
        ? 4.6
        : immersive
          ? 1.65
          : 2.8
    const strafe = pressed('KeyD') - pressed('KeyA') + xr.strafe + stickX
    const advance = pressed('KeyW') - pressed('KeyS') + xr.forward + stickY
    const [dx, dz] = movement(strafe, advance, yaw + headYaw, dt * speed)
    let walked = 0
    if (!paused) {
      if (flying) {
        const vertical = clamp(
          pressed('KeyE') +
            pressed('Space') -
            pressed('KeyQ') -
            pressed('ControlLeft') +
            xr.lift +
            altitude,
          -1,
          1,
        )
        lift = clamp(lift + vertical * dt * speed, 0, 760)
        x = clamp(x + dx, left + 1, right - 1)
        z = clamp(z + dz, top + 1, bottom - 1)
      } else if (dx || dz) {
        const [a, b] = world.walk.move(x + offsetX, z + offsetZ, dx, dz)
        walked = Math.hypot(a - x - offsetX, b - z - offsetZ)
        x = a - offsetX
        z = b - offsetZ
      }
    }
    stride += walked
    if (immersive) {
      rig.position.set(x, lift, z)
      rig.rotation.y = yaw
      const reference = renderer.xr.getReferenceSpace()
      if (frame && reference) sky.controller(frame, reference, rig)
    } else {
      camera.position.set(x, lift + eyeHeight, z)
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
    }
    return {
      x: x + offsetX,
      z: z + offsetZ,
      yaw: yaw + headYaw,
      height: lift + eyeHeight,
      flying,
      immersive,
      walked,
      stride,
    }
  }
  go(0)
  return {
    update,
    toggle,
    go,
    reset: () => go(stop),
    clearObstacle: () => {
      const landing = world.walk.nearest(x, z)
      if (landing) [x, z] = landing
    },
    enterXR,
    pause: (value: boolean) => {
      paused = value
      clear()
      if (value && document.pointerLockElement) document.exitPointerLock()
    },
  }
}
export type Controls = ReturnType<typeof control>
export type Pose = ReturnType<Controls['update']>
