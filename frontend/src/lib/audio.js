/**
 * All sound on the site.
 *
 * Nothing is downloaded: the score, the space ambience and every effect are
 * synthesised live with the Web Audio API. To use a real track instead, drop
 * music.mp3 (or .ogg / .m4a) into src/assets/audio/ and it takes over.
 */
import { useSyncExternalStore } from 'react'

const files = import.meta.glob('../assets/audio/music.{mp3,ogg,m4a,wav}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const trackUrl = Object.values(files)[0]

let ctx = null
let master, musicBus, padBus, pianoBus, ambienceBus, fxBus, reverb
let pianoSeats = [] // low notes to the left, high notes to the right
let timer = null
let track = null
let on = false
const listeners = new Set()

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)

/* ── graph ───────────────────────────────────────────────── */

function impulse(ac, seconds, decay) {
  const length = Math.floor(ac.sampleRate * seconds)
  const buffer = ac.createBuffer(2, length, ac.sampleRate)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    let last = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      // darken the tail so it sounds like a room, not like hiss
      const k = 0.75 - 0.6 * t
      last = last + k * ((Math.random() * 2 - 1) - last)
      data[i] = last * (1 - t) ** decay * Math.min(1, i / 400)
    }
  }
  return buffer
}

function noise(ac, seconds) {
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}

let noiseBuffer = null

export function buildGraph(ac) {
  const gain = (value, to) => {
    const g = ac.createGain()
    g.gain.value = value
    g.connect(to)
    return g
  }
  const limiter = ac.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.ratio.value = 8
  limiter.attack.value = 0.004
  limiter.release.value = 0.25
  limiter.connect(ac.destination)

  master = gain(1, limiter)
  reverb = ac.createConvolver()
  reverb.buffer = impulse(ac, 3.4, 2.2)
  reverb.connect(gain(0.9, master))

  musicBus = gain(0.85, master)
  pianoBus = gain(1, musicBus)
  pianoBus.connect(gain(0.55, reverb))
  pianoSeats = [-0.32, 0, 0.32].map((place) => {
    const pan = ac.createStereoPanner()
    pan.pan.value = place
    pan.connect(pianoBus)
    return pan
  })
  padBus = gain(0.8, musicBus)
  padBus.connect(gain(0.5, reverb))
  ambienceBus = gain(0.5, master)
  fxBus = gain(0.9, master)
  fxBus.connect(gain(0.45, reverb))
  noiseBuffer = noise(ac, 3)
}

/* ── instruments ─────────────────────────────────────────── */

/*
 * Piano and strings are computed once into short samples, then simply played
 * back. A note costs two cheap nodes instead of a dozen live ones, so the
 * score stays light enough for a phone that is also drawing a galaxy.
 */
const RATE = 32000
const STEP = 3 // one sample every three semitones; playback speed does the rest
const samples = new Map()

/** Add a decaying (or, with decay 0, endless) sine to `out`, without calling sin() per sample. */
function addPartial(out, freq, level, decay, phase) {
  const w = (2 * Math.PI * freq) / RATE
  if (w > 2.6) return
  const k = 2 * Math.cos(w)
  let a = Math.sin(phase - w)
  let b = Math.sin(phase)
  const slow = decay ? Math.exp(-1 / (decay * RATE)) : 1
  const fast = decay ? Math.exp(-1 / (decay * 0.2 * RATE)) : 1
  let e1 = level * (decay ? 0.42 : 1)
  let e2 = decay ? level * 0.58 : 0
  for (let i = 0; i < out.length; i++) {
    out[i] += b * (e1 + e2)
    const next = k * b - a
    a = b
    b = next
    e1 *= slow
    e2 *= fast
  }
}

/** A soft felt piano: gently stretched partials, the high ones fading first. */
function makePiano(midi) {
  const f = hz(midi)
  const ring = 2.1 * 2 ** ((60 - midi) / 26)
  const buffer = new AudioBuffer({ length: Math.floor(RATE * Math.min(5, ring * 2.6 + 0.4)), numberOfChannels: 1, sampleRate: RATE })
  const out = buffer.getChannelData(0)
  for (let n = 1; n <= 7; n++) addPartial(out, f * n * Math.sqrt(1 + 0.00035 * n * n), 0.72 / n ** (1.45 + (midi - 48) * 0.012), ring / (1 + 0.62 * (n - 1)), n * 1.3)
  let thud = 0
  for (let i = 0; i < out.length; i++) {
    if (i < 1600) {
      thud += 0.16 * (Math.random() * 2 - 1 - thud) // felt on string
      out[i] += thud * 0.16 * (1 - i / 1600) ** 2
    }
    out[i] *= Math.min(1, i / 150) * Math.min(1, (out.length - i) / 4000)
  }
  return buffer
}

/** Strings: every overtone is a small crowd of near-identical voices, looped seamlessly. */
function makeStrings(midi) {
  const seconds = 4
  const f = hz(midi)
  const buffer = new AudioBuffer({ length: RATE * seconds, numberOfChannels: 2, sampleRate: RATE })
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c)
    for (let n = 1; n <= 9 && f * n < 3200; n++) {
      const level = 0.2 / n / (1 + (f * n / 900) ** 2)
      for (const cents of [-9, -3, 4, 10]) {
        // whole cycles per loop, so the end meets the beginning
        const freq = Math.round(f * n * 2 ** (cents / 1200) * seconds) / seconds
        addPartial(out, freq, level, 0, Math.random() * 6.283)
      }
    }
  }
  return buffer
}

function sampleFor(kind, midi) {
  const root = Math.round(midi / STEP) * STEP
  const key = kind + root
  if (!samples.has(key)) samples.set(key, (kind === 'piano' ? makePiano : makeStrings)(root))
  return [samples.get(key), 2 ** ((midi - root) / 12)]
}

/** Compute the instruments ahead of time, one per idle moment. */
export function prepareMusic() {
  if (trackUrl || typeof AudioBuffer === 'undefined') return
  const jobs = []
  for (let m = 30; m <= 96; m += STEP) jobs.push(['piano', m])
  for (let m = 42; m <= 69; m += STEP) jobs.push(['strings', m])
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 60))
  const next = () => {
    const job = jobs.shift()
    if (!job) return
    sampleFor(...job)
    idle(next)
  }
  idle(next)
}

function piano(ac, midi, at, velocity = 0.5) {
  const [buffer, rate] = sampleFor('piano', midi)
  const src = ac.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  const g = ac.createGain()
  g.gain.value = velocity * 0.34
  src.connect(g)
  g.connect(pianoSeats[midi < 58 ? 0 : midi < 72 ? 1 : 2])
  src.start(at)
}

function strings(ac, midi, at, length, level) {
  const [buffer, rate] = sampleFor('strings', midi)
  const src = ac.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  src.loop = true
  const g = ac.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + length * 0.4)
  g.gain.setValueAtTime(level, at + length * 0.6)
  g.gain.linearRampToValueAtTime(0, at + length)
  src.connect(g)
  g.connect(padBus)
  src.start(at, Math.random() * 3)
  src.stop(at + length + 0.05)
}

/** Glass bell, used for clicks and stardust. */
function bell(ac, midi, at, level = 0.2, length = 1.8, to = fxBus) {
  const f = hz(midi)
  const carrier = ac.createOscillator()
  const mod = ac.createOscillator()
  const depth = ac.createGain()
  const env = ac.createGain()
  carrier.frequency.value = f
  mod.frequency.value = f * 3.51
  depth.gain.setValueAtTime(f * 1.1, at)
  depth.gain.exponentialRampToValueAtTime(1, at + length * 0.5)
  env.gain.setValueAtTime(0.0001, at)
  env.gain.exponentialRampToValueAtTime(level, at + 0.006)
  env.gain.exponentialRampToValueAtTime(0.0001, at + length)
  mod.connect(depth)
  depth.connect(carrier.frequency)
  carrier.connect(env)
  env.connect(to)
  carrier.start(at)
  mod.start(at)
  carrier.stop(at + length + 0.05)
  mod.stop(at + length + 0.05)
}

/* ── the score ───────────────────────────────────────────── */
// D-flat major, eight slow bars of 4/4 that keep returning a little changed.
const BEAT = 60 / 63
const BAR = BEAT * 4
const BARS = [
  { bass: 37, chord: [56, 60, 63, 65], pad: [49, 56, 60, 65] }, // Dbmaj9
  { bass: 36, chord: [56, 60, 63, 68], pad: [48, 56, 60, 63] }, // Ab/C
  { bass: 34, chord: [53, 56, 60, 61], pad: [46, 53, 56, 61] }, // Bbm9
  { bass: 30, chord: [54, 58, 61, 65], pad: [42, 54, 58, 65] }, // Gbmaj7
  { bass: 41, chord: [56, 60, 61, 65], pad: [41, 56, 61, 65] }, // Db/F
  { bass: 42, chord: [58, 61, 65, 68], pad: [42, 54, 61, 68] }, // Gbmaj9
  { bass: 39, chord: [54, 58, 61, 65], pad: [51, 54, 58, 65] }, // Ebm9
  { bass: 32, chord: [56, 61, 63, 68], pad: [44, 56, 61, 63] }, // Absus4
]
// [beat, midi] per bar. A small theme that leans on 9ths.
const THEME = [
  [[0, 77], [1.5, 75], [2, 80]],
  [[0.5, 79], [1.5, 80], [2, 75]],
  [[0, 73], [1.5, 72], [2, 77]],
  [[0.5, 75], [1.5, 73], [2, 70]],
  [[0, 72], [1, 73], [1.5, 77]],
  [[0, 80], [1.5, 82], [2, 84]],
  [[0, 82], [1, 80], [2, 77], [3.5, 75]],
  [[0, 75], [3, 73]],
]
const ARP = [0, 2, 1, 3, 2, 3, 1, 2]

/** Schedule one bar. `cycle` decides how full the arrangement is. */
export function scheduleBar(ac, n, at) {
  const bar = BARS[n % 8]
  const cycle = Math.floor(n / 8) % 4
  const sway = () => (Math.random() - 0.5) * 0.024

  bar.pad.forEach((m, i) => strings(ac, m, at - 0.05, BAR * 1.35, i === 3 ? 0.13 : 0.18))
  piano(ac, bar.bass + 12, at + Math.abs(sway()), 0.42)
  if (cycle > 0) piano(ac, bar.bass, at + 0.01, 0.3)

  const steps = cycle === 0 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6, 7]
  for (const s of steps) {
    const accent = s % 4 === 0 ? 0.3 : 0.2
    piano(ac, bar.chord[ARP[s]], at + (s * BEAT) / 2 + Math.abs(sway()), accent + Math.random() * 0.06)
  }
  if (cycle !== 0 || n % 8 > 3) {
    for (const [beat, midi] of THEME[n % 8]) {
      const when = at + beat * BEAT + Math.abs(sway())
      piano(ac, midi, when, 0.52)
      if (cycle === 3) piano(ac, midi + 12, when + 0.02, 0.16)
    }
  }
  if (n % 4 === 3) bell(ac, 92 + [0, 3, 5][n % 3], at + BEAT * 3, 0.018, 3.2, pianoBus)
}

let barIndex = 0
let nextBar = 0
function conduct() {
  // Two bars ahead, so a throttled background tab never drops a note.
  while (nextBar < ctx.currentTime + BAR * 2) {
    scheduleBar(ctx, barIndex++, nextBar)
    nextBar += BAR
  }
}

function startAmbience(ac) {
  // Solar wind: looped noise under two very slow filter sweeps.
  for (const [freq, q, level, rate, pan] of [
    [320, 0.7, 0.05, 0.045, -0.5],
    [900, 1.4, 0.014, 0.07, 0.5],
  ]) {
    const src = ac.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true
    const filter = ac.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = q
    const lfo = ac.createOscillator()
    lfo.frequency.value = rate
    const amount = ac.createGain()
    amount.gain.value = freq * 0.55
    lfo.connect(amount)
    amount.connect(filter.frequency)
    const g = ac.createGain()
    g.gain.value = level
    const p = ac.createStereoPanner()
    p.pan.value = pan
    src.connect(filter)
    filter.connect(g)
    g.connect(p)
    p.connect(ambienceBus)
    src.start()
    lfo.start()
  }
  // A drone you feel more than hear.
  for (const [midi, level] of [[25, 0.05], [32, 0.028]]) {
    const osc = ac.createOscillator()
    osc.frequency.value = hz(midi)
    const g = ac.createGain()
    g.gain.value = level
    osc.connect(g)
    g.connect(ambienceBus)
    osc.start()
  }
}

/* ── public controls ─────────────────────────────────────── */

const notify = () => listeners.forEach((fn) => fn())

/** Must be called from a click or tap: browsers block sound before that. */
export async function startMusic() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    buildGraph(ctx)
    startAmbience(ctx)
    if (trackUrl) {
      track = new Audio(trackUrl)
      track.loop = true
      ctx.createMediaElementSource(track).connect(musicBus)
    }
    document.addEventListener('visibilitychange', () => {
      if (!on) return
      if (document.hidden) {
        track?.pause()
        ctx.suspend()
      } else {
        ctx.resume()
        track?.play().catch(() => {})
      }
    })
  }
  on = true
  notify()
  await ctx.resume()
  const t = ctx.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setValueAtTime(Math.max(0.0001, master.gain.value * (timer || track ? 1 : 0)), t)
  master.gain.linearRampToValueAtTime(1, t + 2.5)
  if (track) track.play().catch(() => {})
  else if (!timer) {
    nextBar = t + 1.2
    conduct()
    timer = setInterval(conduct, 500)
  }
}

export function stopMusic() {
  if (!ctx) return
  on = false
  notify()
  const t = ctx.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setValueAtTime(master.gain.value, t)
  master.gain.linearRampToValueAtTime(0, t + 0.7)
  setTimeout(() => {
    if (on) return
    track?.pause()
    ctx.suspend()
  }, 800)
}

export const toggleMusic = () => (on ? stopMusic() : startMusic())
export const useMusicOn = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => on,
  )

/** Lean the arrangement towards a chapter: { piano, pad, ambience } in 0..1. */
export function setMood({ piano: p = 1, pad = 0.8, ambience = 0.5 }) {
  if (!ctx) return
  const t = ctx.currentTime
  pianoBus.gain.setTargetAtTime(p, t, 1.4)
  padBus.gain.setTargetAtTime(pad, t, 1.8)
  ambienceBus.gain.setTargetAtTime(ambience, t, 1.8)
}

const playable = () => on && ctx && ctx.state === 'running'

export const sfx = {
  /** Button press: three rising glass notes. */
  chime() {
    if (!playable()) return
    const t = ctx.currentTime
    ;[80, 84, 87].forEach((m, i) => bell(ctx, m, t + i * 0.055, 0.1, 1.6))
  },
  /** Hovering something precious. */
  tick() {
    if (!playable()) return
    bell(ctx, 92, ctx.currentTime, 0.025, 0.5)
  },
  /** Flying through the galaxy. */
  whoosh() {
    if (!playable()) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 0.8
    f.frequency.setValueAtTime(120, t)
    f.frequency.exponentialRampToValueAtTime(2400, t + 2.4)
    f.frequency.exponentialRampToValueAtTime(200, t + 4.2)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.3, t + 2.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.3)
    src.connect(f)
    f.connect(g)
    g.connect(fxBus)
    src.start(t)
    src.stop(t + 4.4)
  },
  /** Wax giving way, then paper sliding on paper. */
  envelope() {
    if (!playable()) return
    const t = ctx.currentTime
    const rustle = (at, length, freq, level) => {
      const src = ctx.createBufferSource()
      src.buffer = noiseBuffer
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 0.6
      f.frequency.setValueAtTime(freq, at)
      f.frequency.linearRampToValueAtTime(freq * 1.7, at + length)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, at)
      // paper is uneven: a handful of random little swells
      for (let i = 1; i < 9; i++) g.gain.linearRampToValueAtTime(level * (0.25 + Math.random() * 0.75), at + (length * i) / 9)
      g.gain.linearRampToValueAtTime(0, at + length)
      src.connect(f)
      f.connect(g)
      g.connect(fxBus)
      src.start(at, Math.random())
      src.stop(at + length + 0.05)
    }
    rustle(t, 0.07, 1800, 0.35)
    rustle(t + 0.5, 0.8, 2600, 0.12)
    rustle(t + 1.6, 1.1, 3400, 0.09)
    ;[73, 77, 80, 84].forEach((m, i) => bell(ctx, m, t + 1.5 + i * 0.14, 0.05, 2.6))
  },
  /** A distant shell: thump, then crackle. */
  firework(level = 1) {
    if (!playable()) return
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(120, t)
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.35)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.32 * level, t)
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
    osc.connect(og)
    og.connect(fxBus)
    osc.start(t)
    osc.stop(t + 0.55)
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(2600, t)
    f.frequency.exponentialRampToValueAtTime(300, t + 0.9)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.16 * level, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1)
    src.connect(f)
    f.connect(g)
    g.connect(fxBus)
    src.start(t, Math.random())
    src.stop(t + 1.05)
    for (let i = 0; i < 14; i++) {
      const at = t + 0.35 + Math.random() * 1.1
      const c = ctx.createBufferSource()
      c.buffer = noiseBuffer
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 3200
      const cg = ctx.createGain()
      cg.gain.setValueAtTime(0.035 * level * Math.random(), at)
      cg.gain.exponentialRampToValueAtTime(0.0001, at + 0.04)
      c.connect(hp)
      hp.connect(cg)
      cg.connect(fxBus)
      c.start(at, Math.random() * 2, 0.06)
    }
  },
}
