// The model city has east at +X and south at +Z. Fit a solar track at
// Toronto's latitude through the sun direction used by the Embree bake.
// This is one illustrative autumn day, independent of the device clock.
const latitude = (43.64885 * Math.PI) / 180
const sinLat = Math.sin(latitude),
  cosLat = Math.cos(latitude)
const noon = 13.2,
  step = Math.PI / 12
const radius = Math.hypot(0.808, 0.29, 0.588)
const sinDec = (0.29 * sinLat - 0.588 * cosLat) / radius
const cosDec = Math.sqrt(1 - sinDec * sinDec)
export const defaultHour = noon + Math.atan2(0.808, 0.29 * cosLat + 0.588 * sinLat) / step

export function wrapHours(hours: number) {
  return ((hours % 24) + 24) % 24
}

export function timeLabel(hours: number) {
  const minutes = Math.round(wrapHours(hours) * 60) % 1440
  const h = Math.floor(minutes / 60)
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

function smooth(lo: number, hi: number, t: number) {
  const u = Math.min(1, Math.max(0, (t - lo) / (hi - lo)))
  return u * u * (3 - 2 * u)
}

export function daylight(hours: number) {
  const angle = (wrapHours(hours) - noon) * step
  const x = -cosDec * Math.sin(angle),
    meridian = cosDec * Math.cos(angle)
  const y = sinLat * sinDec + cosLat * meridian,
    z = sinLat * meridian - cosLat * sinDec
  const sky = smooth(-0.155, 0.17, y)
  const lamps = 1 - smooth(-0.078, 0.094, y)
  const power = smooth(0, 0.138, y) * (0.78 + 0.22 * smooth(0.08, 0.28, y) + 0.26 * smooth(0.29, 0.62, y))
  const high = smooth(0.28, 0.63, y)
  const gold = smooth(0.018, 0.28, y)
  const dusk = smooth(-0.185, -0.032, y) * (1 - smooth(0.023, 0.26, y))
  return { x, y, z, sky, lamps, power, high, gold, dusk }
}

export class SolarClock {
  hour = defaultHour
  dragging = false
  set(value: number) {
    if (Number.isFinite(value)) this.hour = wrapHours(value)
  }
  shift(hours: number) {
    this.set(this.hour + hours)
  }
}
