import type { Point } from './geo.ts'

export const radians = Math.PI / 180
export const eyeHeight = 1.67
export const stepAngle = Math.PI / 6
export function axis(value = 0) {
  const distance = Math.abs(value)
  return distance < 0.15 ? 0 : Math.sign(value) * Math.min(1, ((distance - 0.15) / 0.85) ** 1.4)
}
export function movement(strafe: number, forward: number, yaw: number, amount: number): Point {
  const speed = amount / Math.max(1, Math.hypot(strafe, forward))
  return [
    (strafe * Math.cos(yaw) - forward * Math.sin(yaw)) * speed,
    (-forward * Math.cos(yaw) - strafe * Math.sin(yaw)) * speed,
  ]
}
// Rotating the rig about the origin would swing the head in an arc when
// the player has taken real steps away from the tracking origin.
export function rotateOffset(x: number, z: number, yaw: number): Point {
  return [x * Math.cos(yaw) + z * Math.sin(yaw), z * Math.cos(yaw) - x * Math.sin(yaw)]
}
export interface InputPad {
  axes: readonly number[]
  buttons: readonly { pressed: boolean }[]
}
export class Thumbsticks {
  private turnHeld = false
  private flightHeld = false
  private nextHeld = false
  sample(left?: InputPad, right?: InputPad) {
    const x = right?.axes.at(-2) ?? 0
    const toggle = right?.buttons[4]?.pressed ?? false
    const next = right?.buttons[5]?.pressed ?? false
    const turn = Math.abs(x) > 0.69 && !this.turnHeld ? -Math.sign(x) * stepAngle : 0
    if (Math.abs(x) < 0.28) this.turnHeld = false
    if (turn) this.turnHeld = true
    const result = {
      forward: -axis(left?.axes.at(-1)),
      strafe: axis(left?.axes.at(-2)),
      lift: -axis(right?.axes.at(-1)),
      boost: left?.buttons[1]?.pressed ?? false,
      turn,
      toggle: toggle && !this.flightHeld,
      next: next && !this.nextHeld,
    }
    this.flightHeld = toggle
    this.nextHeld = next
    return result
  }
}
