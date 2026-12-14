import * as T from 'three'
import type { Surfaces } from './surfaces.ts'
import { createProbes } from './probes.ts'

// Build a view of the local street for glass from rendered geometry. A capture
// costs one extra low-resolution view per frame for six frames. Keep the old
// cube until every new face is valid. Never redirect the headset's framebuffer.
export function streetReflections(renderer: T.WebGLRenderer, scene: T.Scene, state: Surfaces) {
  const cube = () =>
    new T.WebGLCubeRenderTarget(256, {
      type: T.UnsignedByteType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
  let front = cube(),
    back = cube()
  const camera = new T.CubeCamera(0.47, 2400, back)
  camera.coordinateSystem = renderer.coordinateSystem
  camera.updateCoordinateSystem()
  const u = state.uniforms
  const getProbe = createProbes()
  let immersive = false,
    heritage = false
  function setHeritage(enabled: boolean) {
    if (heritage === enabled) return
    heritage = enabled
    // Drop all six faces, including any partial capture of the old street.
    face = -1
    u.uStreetView.value = null
    u.uLocal.value = 0
  }
  const position = new T.Vector3(),
    sun = new T.Vector3(),
    direction = new T.Vector3()
  let face = -1,
    changedAt = 0
  const cd = new T.Vector3()
  function update(now: number, x: number, z: number, height: number, dragging: boolean) {
    if (renderer.xr.isPresenting) {
      immersive = true
      face = -1
      const probe = height < 49 ? getProbe(x, z, u.uDay.value, heritage) : undefined
      u.uStreetView.value = probe?.texture ?? null
      u.uLocal.value = probe?.weight ?? 0
      if (probe) u.uProbeOrigin.value.copy(probe.origin)
      return
    }
    if (immersive) {
      immersive = false
      u.uStreetView.value = null
    }
    position.set(x, height + 0.64, z)
    const distance = position.distanceTo(u.uProbeOrigin.value)
    const age = sun.distanceTo(u.uSun.value)
    u.uLocal.value = u.uStreetView.value
      ? (1 - T.MathUtils.smoothstep(distance, 15, 68)) * (1 - T.MathUtils.smoothstep(age, 0.08, 0.34))
      : 0
    if (cd.distanceToSquared(u.uSun.value) > 0.000001) {
      changedAt = now
      cd.copy(u.uSun.value)
    }
    if (height > 49 || dragging) {
      face = -1
      return
    }
    if (
      face !== -1 &&
      (camera.position.distanceTo(position) > 8 || direction.distanceTo(u.uSun.value) > 0.02)
    )
      face = -1
    if (face === -1) {
      if (u.uStreetView.value && (now - changedAt < 0.18 || (distance < 22 && age < 0.089))) return
      camera.position.copy(position)
      camera.updateMatrixWorld()
      direction.copy(u.uSun.value)
      face = 0
    }
    const oldReflect = u.uReflect.value,
      oldCheap = u.uCheap.value
    const target = renderer.getRenderTarget()
    // Skip reflections of reflections. Keep direct light and the baked volume.
    const weight = u.uLocal.value
    u.uReflect.value = 0
    u.uCheap.value = 1
    u.uLocal.value = 0
    back.texture.mipmapsAutoUpdate = face === 5
    renderer.setRenderTarget(back, face)
    renderer.render(scene, camera.children[face] as T.PerspectiveCamera)
    renderer.setRenderTarget(target)
    u.uReflect.value = oldReflect
    u.uCheap.value = oldCheap
    u.uLocal.value = weight
    if (++face === 6) {
      ;[front, back] = [back, front]
      u.uStreetView.value = front.texture
      u.uLocal.value = 1
      u.uProbeOrigin.value.copy(camera.position)
      sun.copy(direction)
      face = -1
    }
  }
  return Object.assign(update, { setHeritage })
}
