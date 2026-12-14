import type { BufferGeometry } from 'three'
import type { Pose } from './controls.ts'
import { type TrafficPose, trafficPoses } from './traffic.ts'

// The control rig already includes XR head rotation and tracked movement.
// Project into ear space, using a soft minimum distance to avoid an abrupt
// stereo flip if a car passes directly through the listener's position.
export function spatial(p: Pose, x: number, y: number, z: number, radius = 44) {
  const dx = x - p.x,
    dz = z - p.z
  const distance = Math.hypot(dx, y - p.height, dz, 1.4)
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const pan = (0.92 * (dx * c - dz * s)) / distance
  const front = (-dx * s - dz * c) / distance
  const gain = ((0.82 + 0.18 * front) * Math.max(0, 1 - (distance / radius) ** 2)) / (1 + distance / 7)
  return { pan, front, gain, distance }
}

interface Motion {
  x: number
  y: number
  z: number
}
export function trafficSound(p: Pose, car: TrafficPose, velocity?: Motion) {
  const { pan, front, gain, distance } = spatial(p, car.x, 0.48, car.z)
  const dx = car.x - p.x,
    dz = car.z - p.z
  const radial = (car.speed * (dx * Math.cos(car.angle) + dz * Math.sin(car.angle))) / distance
  const approach = velocity
    ? (dx * velocity.x + dz * velocity.z + (0.48 - p.height) * velocity.y) / distance
    : 0
  const doppler = (343 + Math.min(23, Math.max(-23, approach))) / (343 + radial)
  const speed = Math.min(car.speed / 11, 1)
  const pitch = (31 + car.style * 0.87 + speed * (car.braking ? 15 : 31)) * doppler
  return {
    pan,
    pitch,
    engine: gain * (0.005 + speed * (car.braking ? 0.006 : 0.016)),
    tyres: gain * speed * 0.174,
    hiss: (665 + speed * 690 + front * 220) * doppler,
  }
}

// Three stable voice slots. Generate each motor and tyre contact patch once
// and retune them when the closest cars change, with no audio node churn.
function carVoice(audio: AudioContext, bed: AudioBuffer, bus: GainNode, wave: PeriodicWave) {
  const pan = audio.createStereoPanner()
  pan.connect(bus)
  const motor = audio.createOscillator()
  motor.setPeriodicWave(wave)
  // Begin at idle. The default oscillator would glide down from 440 Hz
  // the first time this slot was assigned a car.
  motor.frequency.value = 36
  const engine = audio.createGain()
  engine.gain.value = 0
  motor.connect(engine).connect(pan)
  motor.start()
  const source = audio.createBufferSource()
  source.buffer = bed
  source.loop = true
  const road = audio.createBiquadFilter()
  road.type = 'bandpass'
  road.Q.value = 0.87
  const tyres = audio.createGain()
  tyres.gain.value = 0
  source.connect(road).connect(tyres).connect(pan)
  source.start(0, Math.random() * 5)
  return {
    id: undefined as number | undefined,
    tune(p: Pose, v: Motion | undefined, car?: TrafficPose) {
      const t = audio.currentTime
      this.id = car?.id
      const sound = car && trafficSound(p, car, v)
      engine.gain.setTargetAtTime(sound?.engine ?? 0, t, 0.064)
      tyres.gain.setTargetAtTime(sound?.tyres ?? 0, t, 0.055)
      if (!sound) return
      motor.frequency.setTargetAtTime(sound.pitch, t, 0.056)
      road.frequency.setTargetAtTime(sound.hiss, t, 0.052)
      pan.pan.setTargetAtTime(sound.pan, t, 0.026)
    },
  }
}

interface Head {
  x: number
  y: number
  z: number
  east: boolean
}

// Read only the upper LED quads from the current street hardware batch.
// Each is a group of four vertices. Tile 34 is north/south, 39 east/west.
export function signalHeads(geometry: BufferGeometry) {
  const heads: Head[] = []
  const { position, tile } = geometry.attributes
  for (let i = 0; i + 3 < tile.count; i++) {
    const k = tile.getZ(i)
    if (k !== 34 && k !== 39) continue
    heads.push({
      x: (position.getX(i) + position.getX(i + 2)) / 2,
      y: (position.getY(i) + position.getY(i + 2)) / 2,
      z: (position.getZ(i) + position.getZ(i + 2)) / 2,
      east: k === 39,
    })
    i += 3
  }
  return heads
}

// Same two 22 s half-cycles and 12 s walk window as crossingLED.
// Use a single nearby head to avoid stacking tones from opposing poles.
export function crossingCue(heads: Head[], p: Pose, time: number) {
  const clock = time + 5
  const half = Math.floor(clock / 22),
    east = half % 2 === 1
  const t = clock - half * 22,
    repeat = east ? 1 : 1.56
  const tick = Math.floor(t / repeat)
  if (t >= 12 || t - tick * repeat > 0.09) return
  let range = 18,
    best: Head | undefined
  for (const head of heads) {
    if (head.east !== east) continue
    const distance = Math.hypot(head.x - p.x, head.y - p.height, head.z - p.z)
    if (distance < range) {
      range = distance
      best = head
    }
  }
  if (!best) return
  const { gain, pan } = spatial(p, best.x, best.y, best.z, 18)
  return { east, key: half * 12 + tick, gain, pan }
}

// Original, softly enveloped synthesis based on the City of Toronto's APS
// examples. The east/west chirp falls from 3.75 to 1.9 kHz. The north/south
// cuckoo has two harmonic notes with a short gap between them.
function walkTone(audio: AudioContext, east: boolean) {
  const rate = audio.sampleRate
  const tone = audio.createBuffer(1, Math.ceil(rate * (east ? 0.13 : 0.48)), rate)
  const data = tone.getChannelData(0)
  function note(start: number, duration: number, from: number, to: number) {
    let phase = 0
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate
      phase += (2 * Math.PI * from * (to / from) ** (t / duration)) / rate
      const shape = Math.min(1, t / 0.008, (duration - t) / 0.028)
      const pulse = east
        ? Math.sin(phase)
        : 0.54 * Math.sin(phase) + 0.21 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase)
      data[Math.floor(start * rate) + i] = pulse * shape
    }
  }
  if (east) note(0, 0.122, 3750, 1900)
  else {
    note(0, 0.106, 1075, 1064)
    note(0.306, 0.162, 877, 860)
  }
  return tone
}

// A continuous low rumble, moving traffic, walk tones and stride-based footfalls.
// No samples or media requests. The graph is silent until a user gesture.
export function soundscape(signals: () => BufferGeometry | undefined) {
  let ctx: AudioContext | undefined, bus: GainNode
  let enabled = false
  let lastStep = 0
  let air: GainNode, rumble: GainNode, bed: AudioBuffer
  let voices: ReturnType<typeof carVoice>[]
  let cuckoo: AudioBuffer, chirp: AudioBuffer
  let lastGeometry: BufferGeometry | undefined,
    heads: Head[] = []
  let previous: Pose | undefined,
    lastUpdate = -Infinity,
    lastCue = -1
  function init() {
    const audio = new AudioContext()
    bus = audio.createGain()
    bus.gain.value = 0
    bus.connect(audio.destination)
    bed = audio.createBuffer(1, audio.sampleRate * 6, audio.sampleRate)
    const samples = bed.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    function noise(freq: number, q: number, level: number) {
      const source = audio.createBufferSource()
      source.buffer = bed
      source.loop = true
      const filter = audio.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = freq
      filter.Q.value = q
      const gain = audio.createGain()
      gain.gain.value = level
      source.connect(filter).connect(gain).connect(bus)
      source.start(0, Math.random() * 5)
      return gain
    }
    air = noise(940, 0.85, 0.023)
    rumble = noise(104, 0.7, 0.25)
    noise(245, 1.4, 0.054)
    const wave = audio.createPeriodicWave(
      new Float32Array(7),
      new Float32Array([0, 0.19, 0.81, 0.48, 0.21, 0.13, 0.07]),
    )
    voices = Array.from({ length: 3 }, () => carVoice(audio, bed, bus, wave))
    cuckoo = walkTone(audio, false)
    chirp = walkTone(audio, true)
    return audio
  }
  async function toggle() {
    ctx ??= init()
    const audio = ctx
    if (!enabled) await audio.resume()
    enabled = !enabled
    previous = undefined
    lastUpdate = -Infinity
    // A muted listener may move far enough to unload this street mesh.
    lastGeometry = undefined
    heads = []
    bus.gain.setTargetAtTime(enabled ? 0.65 : 0, audio.currentTime, 0.15)
    return enabled
  }
  function step(p: Pose, elapsed: number) {
    if (!ctx || !enabled) return
    const t = ctx.currentTime
    const dt = elapsed - lastUpdate
    if (dt >= 1 / 30) {
      air.gain.setTargetAtTime(p.flying ? 0.062 : 0.013, t, 0.4)
      rumble.gain.setTargetAtTime(0.24 / (1 + p.height / 82), t, 0.3)
      let v: Motion | undefined
      if (previous && dt < 0.22) {
        const x = (p.x - previous.x) / dt,
          y = (p.height - previous.height) / dt,
          z = (p.z - previous.z) / dt
        // A jump to another stop is not an enormous listener velocity.
        if (Math.hypot(x, y, z) < 100) v = { x, y, z }
      }
      previous = p
      lastUpdate = elapsed
      const distance = (car: TrafficPose) => (car.x - p.x) ** 2 + (car.z - p.z) ** 2
      const cars =
        p.height > 45
          ? []
          : trafficPoses(elapsed, p.x, p.z, 44)
              .sort((a, b) => distance(a) - distance(b))
              .slice(0, voices.length)
      for (const voice of voices) {
        const car = cars.find((c) => c.id === voice.id)
        if (car) voice.tune(p, v, car)
        else if (voice.id !== undefined) voice.tune(p, v)
      }
      for (const car of cars) {
        if (voices.some((voice) => voice.id === car.id)) continue
        voices.find((voice) => voice.id === undefined)?.tune(p, v, car)
      }
      const geometry = signals()
      if (geometry !== lastGeometry) {
        lastGeometry = geometry
        heads = geometry ? signalHeads(geometry) : []
      }
      const cue = crossingCue(heads, p, elapsed)
      if (cue && cue.key !== lastCue) {
        lastCue = cue.key
        const source = ctx.createBufferSource()
        source.buffer = cue.east ? chirp : cuckoo
        const gain = ctx.createGain()
        gain.gain.value = cue.gain * (cue.east ? 0.019 : 0.034)
        const pan = ctx.createStereoPanner()
        pan.pan.value = cue.pan
        source.connect(gain).connect(pan).connect(bus)
        source.start()
      }
    }
    if (!p.walked || p.stride - lastStep < 0.79) return
    lastStep = p.stride
    for (const [freq, offset, loud] of [
      [118, 0, 0.35],
      [1350, 0.035, 0.06],
    ]) {
      const source = ctx.createBufferSource()
      source.buffer = bed
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = freq
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0001, t + offset)
      gain.gain.exponentialRampToValueAtTime(loud, t + offset + 0.009)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.16)
      source.connect(f).connect(gain).connect(bus)
      source.start(t + offset, Math.random() * 5, 0.17)
    }
  }
  return { toggle, step }
}
