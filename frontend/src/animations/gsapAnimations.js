import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import SplitType from 'split-type'
import { reducedMotion } from '../lib/device'
import { journey } from '../lib/journey'

gsap.registerPlugin(ScrollTrigger, useGSAP)
export { gsap, ScrollTrigger, useGSAP }

/**
 * Animate the 3D world. Deferred so it never belongs to a component's GSAP
 * context, which would rewind the world when that component unmounts.
 */
export const moveWorld = (vars) => {
  window.setTimeout(() => gsap.to(journey, { overwrite: 'auto', ...vars }), 0)
}

/** Split text for animation. Returns the pieces and a way to undo it. */
export function split(el, types = 'words, chars') {
  const s = new SplitType(el, { types, tagName: 'span' })
  return { words: s.words ?? [], chars: s.chars ?? [], revert: () => s.revert() }
}

/** The scroll range of a pinned chapter. `length` is in screens. */
export const pinned = (id, trigger, length, extra) => ({
  id,
  trigger,
  start: 'clamp(top top)',
  end: () => `+=${Math.round(window.innerHeight * length)}`,
  pin: true,
  scrub: reducedMotion ? true : 0.7,
  invalidateOnRefresh: true,
  ...extra,
})

const random = gsap.utils.random
const offsetToCentre = (el, box) => {
  const a = el.getBoundingClientRect()
  const b = box.getBoundingClientRect()
  return a.left + a.width / 2 - (b.left + b.width / 2)
}

/* ── the message: seven ways for a sentence to arrive and to leave ───────
   Each entry gets a timeline, the sentence, and the moment it is due.
   `arrive` takes 0.36 of a unit, `leave` takes 0.2.                       */
export const sentences = [
  {
    // Out of the distance, like a year coming towards you.
    types: 'words, chars',
    arrive: (tl, el, { chars }, at) => {
      tl.fromTo(chars, { opacity: 0, z: -900, rotationY: () => random(-70, 70) }, { opacity: 1, z: 0, rotationY: 0, duration: 0.26, ease: 'power3.out', stagger: { amount: 0.1, from: 'center' } }, at)
    },
    leave: (tl, el, { chars }, at) => {
      tl.to(chars, { opacity: 0, z: 420, duration: 0.14, ease: 'power2.in', stagger: { amount: 0.05, from: 'edges' } }, at)
    },
  },
  {
    // Calendar pages. The number counts itself up, day by day.
    types: 'words',
    arrive: (tl, el, { words }, at) => {
      tl.fromTo(words, { opacity: 0, rotationX: -100, transformOrigin: '50% 0%' }, { opacity: 1, rotationX: 0, duration: 0.2, ease: 'back.out(1.6)', stagger: 0.035 }, at)
      const number = words.find((w) => /\d/.test(w.textContent))
      if (!number) return
      const total = parseInt(number.textContent.replace(/\D/g, ''), 10)
      const count = { day: 0 }
      number.style.minWidth = `${number.offsetWidth}px`
      number.classList.add('is-counting')
      tl.to(count, { day: total, duration: 0.36, ease: 'power2.out', onUpdate: () => (number.textContent = Math.round(count.day)) }, at)
    },
    leave: (tl, el, { words }, at) => {
      tl.to(words, { opacity: 0, rotationX: 95, transformOrigin: '50% 100%', duration: 0.14, ease: 'power2.in', stagger: 0.012 }, at)
    },
  },
  {
    // Words surfacing out of fog, in no particular order.
    types: 'words',
    arrive: (tl, el, { words }, at) => {
      tl.fromTo(words, { opacity: 0, filter: 'blur(18px)', x: () => random(-34, 34), scale: 1.18 }, { opacity: 1, filter: 'blur(0px)', x: 0, scale: 1, duration: 0.22, ease: 'sine.out', stagger: { amount: 0.14, from: 'random' } }, at)
    },
    leave: (tl, el, { words }, at) => {
      tl.to(words, { opacity: 0, filter: 'blur(14px)', y: () => random(-26, 26), duration: 0.16, ease: 'sine.in', stagger: { amount: 0.04, from: 'random' } }, at)
    },
  },
  {
    // A sweep of golden light writes the wish as it passes.
    types: 'words',
    arrive: (tl, el, { words }, at) => {
      words.forEach((w) => w.classList.add('is-swept'))
      tl.set(el, { opacity: 1 }, at)
      tl.fromTo(words, { backgroundPosition: '100% 0' }, { backgroundPosition: '0% 0', duration: 0.18, ease: 'none', stagger: { amount: 0.18 } }, at)
    },
    leave: (tl, el, { words }, at) => {
      tl.to(words, { yPercent: -40, opacity: 0, duration: 0.14, ease: 'power2.in', stagger: { amount: 0.06 } }, at)
    },
  },
  {
    // The sentence itself smiles.
    types: 'words, chars',
    arrive: (tl, el, { chars }, at) => {
      // -1 at the left end of the sentence, 1 at the right
      const bend = (c) => offsetToCentre(c, el) / Math.max(1, ...chars.map((o) => Math.abs(offsetToCentre(o, el))))
      const depth = () => Math.min(46, el.offsetWidth * 0.055)
      tl.fromTo(
        chars,
        { opacity: 0, y: -90, rotation: () => random(-40, 40) },
        { opacity: 1, y: (i, c) => depth() * (0.5 - 1.5 * bend(c) ** 2), rotation: (i, c) => -bend(c) * 9, duration: 0.24, ease: 'bounce.out', stagger: { amount: 0.12 } },
        at,
      )
    },
    leave: (tl, el, { chars }, at) => {
      tl.to(chars, { opacity: 0, y: 60, scale: 0.6, duration: 0.14, ease: 'power2.in', stagger: { amount: 0.05, from: 'center' } }, at)
    },
  },
  {
    // Like a photograph developing: overexposed first, then there.
    types: 'words',
    arrive: (tl, el, { words }, at) => {
      tl.fromTo(
        words,
        { opacity: 0, filter: 'brightness(4) blur(9px)', rotation: (i) => (i % 2 ? 7 : -7), scale: 0.86 },
        { opacity: 1, filter: 'brightness(1) blur(0px)', rotation: 0, scale: 1, duration: 0.24, ease: 'power2.out', stagger: 0.05 },
        at,
      )
    },
    leave: (tl, el, { words }, at) => {
      tl.to(words, { opacity: 0, x: (i) => (i - (words.length - 1) / 2) * 90, rotation: (i) => (i % 2 ? 6 : -6), duration: 0.16, ease: 'power2.in' }, at)
    },
  },
  {
    // Rises letter by letter like lanterns, then every letter goes into the heart.
    types: 'words, chars',
    arrive: (tl, el, { chars }, at) => {
      tl.fromTo(chars, { opacity: 0, y: () => random(50, 130), x: () => random(-16, 16) }, { opacity: 1, y: 0, x: 0, duration: 0.22, ease: 'power2.out', stagger: { amount: 0.14, from: 'random' } }, at)
    },
    leave: (tl, el, { chars }, at) => {
      tl.to(chars, { x: (i, c) => -offsetToCentre(c, el), y: () => -window.innerHeight * 0.42, scale: 0, opacity: 0, duration: 0.17, ease: 'power2.in', stagger: { amount: 0.04, from: 'edges' } }, at)
    },
  },
]

/** Letters gather from a loose cloud: the voice of the intro. */
export function gather(chars) {
  return gsap.fromTo(
    chars,
    { opacity: 0, x: () => random(-60, 60), y: () => random(-46, 46), rotation: () => random(-50, 50), scale: 0.4 },
    { opacity: 1, x: 0, y: 0, rotation: 0, scale: 1, duration: 1.5, ease: 'power3.out', stagger: { amount: 1.5 } },
  )
}
/** ...and drift apart again. */
export function scatter(chars, duration = 1) {
  return gsap.to(chars, { opacity: 0, y: () => random(-80, -20), x: () => random(-40, 40), rotation: () => random(-30, 30), duration, ease: 'power2.in', stagger: { amount: 0.4, from: 'random' } })
}

/** Letters rising from behind an unseen edge, middle first. */
export function rise(chars, options) {
  return gsap.fromTo(chars, { yPercent: 115, opacity: 0, rotationX: -70 }, { yPercent: 0, opacity: 1, rotationX: 0, duration: 1.6, ease: 'expo.out', stagger: { each: 0.05, from: 'center' }, ...options })
}

/** Words settling into focus. */
export function focus(words, options) {
  return gsap.fromTo(words, { opacity: 0, filter: 'blur(10px)', y: 12 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 1.3, ease: 'power2.out', stagger: 0.09, ...options })
}
