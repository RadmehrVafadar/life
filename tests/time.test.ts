import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultHour, daylight, timeLabel, wrapHours } from '../src/day.ts'

test('Toronto sun travels from east to west and returns through midnight', () => {
  const morning = daylight(9),
    noon = daylight(13.2),
    evening = daylight(17),
    night = daylight(0)
  assert.ok(morning.x > 0 && evening.x < 0 && noon.z > 0)
  assert.ok(noon.y > morning.y && noon.y > evening.y && night.y < 0)
  assert.ok(noon.power > evening.power && evening.power > night.power)
  assert.equal(night.power, 0)
  assert.equal(night.lamps, 1)
  assert.equal(noon.lamps, 0)
  for (let h = 0; h < 24; h += 0.05) {
    const s = daylight(h)
    assert.ok(Math.abs(Math.hypot(s.x, s.y, s.z) - 1) < 1e-6)
    assert.ok(s.y >= 0 || s.power === 0)
    assert.ok(Math.abs(s.lamps - daylight(h + 0.001).lamps) < 0.01)
  }
  assert.deepEqual(daylight(0), daylight(24))
  assert.equal(wrapHours(-49), 23)
  assert.equal(timeLabel(-0.25), '11:45 PM')
  assert.equal(timeLabel(23.999), '12:00 AM')
  assert.equal(timeLabel(12), '12:00 PM')
})
test('opening sun aligns with source of the golden-hour irradiance bake', () => {
  const { x, y, z } = daylight(defaultHour)
  const l = Math.hypot(-0.808, 0.29, 0.588)
  assert.ok(Math.abs(x + 0.808 / l) + Math.abs(y - 0.29 / l) + Math.abs(z - 0.588 / l) < 0.001)
})
