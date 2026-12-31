/**
 * The journey: one shared, mutable record of where the visitor is.
 *
 * The page is a line of chapters. Chapter i covers [2i, 2i+1] and the flight
 * to the next one covers [2i+1, 2i+2], so `pos` alone describes everything.
 * The DOM writes to it, the 3D world reads it every frame. No React renders.
 */
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useSyncExternalStore } from 'react'

export const CHAPTERS = ['hero', 'gallery', 'story', 'letter', 'sky', 'ending']
export const START = Object.fromEntries(CHAPTERS.map((id, i) => [id, i * 2]))

export const journey = {
  pos: 0, // where the scroll is
  cam: 0, // eased copy the camera follows
  form: 0, // galaxy gathering itself, 0..1
  enter: 0, // flight out of the intro, 0..1
  bloomHeart: 0, // heart arriving in the hero, 0..1
  open: 0, // envelope opening, 0..1
  warm: 0, // the letter's candle-lit mood, 0..1
  wish: 0, // camera tilting up to the wish, 0..1
  gold: 0, // golden rain, 0..1
  flowers: 0, // the field waking up, 0..1
  hover: -1, // hovered photo
  held: -1, // photo open in the album (hidden in 3D)
  pointer: { x: 0, y: 0 },
}

const clamp01 = (v) => Math.min(1, Math.max(0, v))

/** Recompute `pos` from the pinned sections' scroll ranges. */
export function readScroll(y) {
  let pos = 0
  for (let i = 0; i < CHAPTERS.length; i++) {
    const st = ScrollTrigger.getById(CHAPTERS[i])
    if (!st) return
    if (y >= st.start) {
      pos = i * 2 + (st.end > st.start ? clamp01((y - st.start) / (st.end - st.start)) : 0)
      const next = ScrollTrigger.getById(CHAPTERS[i + 1])
      if (next && y > st.end) pos = i * 2 + 1 + clamp01((y - st.end) / Math.max(1, next.start - st.end))
    }
  }
  journey.pos = pos
  const nearest = Math.min(CHAPTERS.length - 1, Math.floor((pos + 0.5) / 2))
  setUi({ chapter: CHAPTERS[nearest] })
}

/** 1 while inside [a, b], easing to 0 over `soft` on both sides. */
export function presence(a, b, soft = 0.4, p = journey.cam) {
  return clamp01((p - a + soft) / soft) * clamp01((b + soft - p) / soft)
}

/* ── the few things React does need to re-render for ── */
let ui = {
  ready: false, // 3D world compiled
  phase: 'intro', // intro | entering | inside
  chapter: 'hero',
  album: null, // { index, rect }
  letter: 'sealed', // sealed | opening | reading | read
  run: 0, // bumps on replay
}
const listeners = new Set()

export const getUi = () => ui
export function setUi(patch) {
  if (Object.keys(patch).every((k) => Object.is(ui[k], patch[k]))) return
  ui = { ...ui, ...patch }
  listeners.forEach((fn) => fn())
}
export function useUi(select) {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => select(ui),
  )
}

/* ── fireworks bus: the DOM asks, the 3D sky answers ── */
const skyListeners = new Set()
export const onFirework = (fn) => {
  skyListeners.add(fn)
  return () => skyListeners.delete(fn)
}
/** x, y in -1..1 screen space. */
export const firework = (x, y, options = {}) => skyListeners.forEach((fn) => fn(x, y, options))

// While developing, `universe` in the console lets you poke at the world.
if (import.meta.env.DEV) window.universe = { journey, setUi, getUi, ScrollTrigger, firework }
