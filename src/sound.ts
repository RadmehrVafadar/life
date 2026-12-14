import type { Pose } from './controls.ts'

// A continuous low rumble, passing tyre hiss and surface-sensitive footfalls.
// No samples or media requests. The graph is silent until a user gesture.
export function soundscape() {
  let ctx: AudioContext | undefined, bus: GainNode
  let enabled = false
  let lastStep = 0
  let air: GainNode, rumble: GainNode, bed: AudioBuffer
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
    for (const [rate, pan] of [
      [0.067, 0.65],
      [0.102, -0.35],
      [0.18, 0.74],
    ]) {
      const source = audio.createBufferSource()
      source.buffer = bed
      source.loop = true
      const f = audio.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = 575
      f.Q.value = 0.72
      const gain = audio.createGain()
      gain.gain.value = 0.041
      const mod = audio.createOscillator()
      mod.frequency.value = rate
      const motion = audio.createGain()
      motion.gain.value = 0.035
      const panner = audio.createStereoPanner()
      panner.pan.value = pan
      mod.connect(motion).connect(gain.gain)
      source.connect(f).connect(gain).connect(panner).connect(bus)
      source.start(0, rate * 25)
      mod.start()
    }
    return audio
  }
  async function toggle() {
    ctx ??= init()
    const audio = ctx
    if (!enabled) await audio.resume()
    enabled = !enabled
    bus.gain.setTargetAtTime(enabled ? 0.65 : 0, audio.currentTime, 0.15)
    return enabled
  }
  function step(p: Pose) {
    if (!ctx || !enabled) return
    const t = ctx.currentTime
    air.gain.setTargetAtTime(p.flying ? 0.062 : 0.013, t, 0.4)
    rumble.gain.setTargetAtTime(0.24 / (1 + p.height / 82), t, 0.3)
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
