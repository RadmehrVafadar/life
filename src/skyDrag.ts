import * as T from 'three'
import { timeLabel, type SolarClock } from './day.ts'

// Only hit-test once, at grab time. Keeping the grab through buildings and
// across the horizon makes a long sweep possible from a narrow street.
export function skyDrag(scene: T.Scene, camera: T.PerspectiveCamera, clock: SolarClock) {
  const ray = new T.Raycaster()
  const hits: T.Intersection[] = []
  function openSky() {
    if (ray.ray.direction.y <= 0.025) return false
    hits.length = 0
    scene.traverseVisible((object) => {
      if (hits.length || !(object instanceof T.Mesh) || object.userData.sky) return
      ray.intersectObject(object, false, hits)
    })
    return hits.length === 0
  }
  const ndc = new T.Vector2()
  const pixelTravel = () => Math.max(330, innerWidth * 0.86)
  let active = 'none'
  function start(x: number, y: number) {
    const locked = document.pointerLockElement !== null
    ndc.set(locked ? 0 : (x / innerWidth) * 2 - 1, locked ? 0 : 1 - (y / innerHeight) * 2)
    ray.setFromCamera(ndc, camera)
    active = openSky() ? 'pending' : 'look'
  }
  function drag(dx: number, dy: number, look: (dx: number, dy: number) => void) {
    if (active === 'pending') {
      if (dx === 0 && dy === 0) return
      // An initial vertical drag can still look down from a fully skyward view.
      active = Math.abs(dy) > Math.abs(dx) * 1.4 ? 'look' : 'time'
    }
    if (active === 'time') {
      clock.dragging = true
      clock.shift((dx * 24) / pixelTravel())
    } else look(dx, dy)
  }
  // A controller cursor and time readout rendered in stereo. The DOM overlay is
  // intentionally absent from the immersive framebuffer.
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  const tag = new T.Sprite(new T.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }))
  tag.scale.set(0.49, 0.1225, 1)
  const cursor = new T.Sprite(
    new T.SpriteMaterial({ color: 0xffd29b, depthWrite: false, toneMapped: false }),
  )
  cursor.scale.set(0.012, 0.012, 1)
  tag.visible = cursor.visible = false
  scene.add(tag, cursor)
  let label = ''
  function display() {
    const current = timeLabel(clock.hour)
    if (!ctx || label === current) return
    label = current
    ctx.clearRect(0, 0, 512, 128)
    ctx.fillStyle = 'rgba(14,21,27,.88)'
    ctx.beginPath()
    ctx.roundRect(0, 0, 512, 128, 64)
    ctx.fill()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffe1b8'
    ctx.font = 'bold 68px Arial'
    ctx.fillText(current, 256, 67)
    texture.needsUpdate = true
  }
  const aim = new T.Quaternion(),
    direction = new T.Vector3(),
    origin = new T.Vector3()
  const last = new T.Vector3(),
    side = new T.Vector3()
  const held = new Set<XRInputSource>()
  let grab: XRInputSource | undefined
  function end() {
    active = 'none'
    clock.dragging = false
    held.clear()
    grab = undefined
    cursor.visible = tag.visible = false
  }
  function controller(frame: XRFrame, reference: XRReferenceSpace, rig: T.Group) {
    cursor.visible = tag.visible = false
    let tracked = false
    for (const source of frame.session.inputSources) {
      if (source.targetRayMode !== 'tracked-pointer') continue
      const pose = frame.getPose(source.targetRaySpace, reference)
      if (!pose) continue
      const { position: p, orientation: q } = pose.transform
      aim.set(q.x, q.y, q.z, q.w)
      direction.set(0, 0, -1).applyQuaternion(aim).applyQuaternion(rig.quaternion)
      origin.set(p.x, p.y, p.z).applyQuaternion(rig.quaternion).add(rig.position)
      const pressed = source.gamepad?.buttons[0]?.pressed
      if (!pressed) held.delete(source)
      if (!grab && pressed && !held.has(source)) {
        held.add(source)
        ray.set(origin, direction)
        if (openSky()) {
          grab = source
          last.copy(direction)
          side.set(1, 0, 0).applyQuaternion(rig.quaternion)
          // Freeze the tangent at the grab so crossing north never jumps by a day.
          if (direction.y < 0.95) side.set(-direction.z, 0, direction.x).normalize()
        }
      }
      if (grab === source) {
        if (!pressed) {
          end()
          return
        }
        tracked = true
        const delta = direction.dot(side) - last.dot(side)
        if (Math.abs(delta) > 0.002) {
          clock.shift(delta * 10)
          last.copy(direction)
        }
        clock.dragging = true
        tag.position.copy(origin).addScaledVector(direction, 1.8)
        tag.position.y += 0.105
        tag.visible = true
        display()
      }
      if (
        source === grab ||
        (!grab && direction.y > 0.14 && (source.handedness === 'right' || !cursor.visible))
      ) {
        cursor.visible = true
        cursor.position.copy(origin).addScaledVector(direction, 1.8)
      }
    }
    if (grab && !tracked) end()
  }
  return { start, drag, controller, end }
}
