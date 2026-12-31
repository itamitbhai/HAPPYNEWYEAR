/** Where everything floats. The whole site is one continuous flight along -z. */
import { memories } from '../data/memories'

export const PHOTOS = Math.max(1, memories.length)
export const PHOTO_GAP = 9
export const GALAXY_Z = 46
export const HEART_Z = 0
export const photoZ = (i) => -18 - i * PHOTO_GAP
export const STORY_Z = photoZ(PHOTOS - 1) - 48
export const LETTER_Z = STORY_Z - 48
export const SKY_Z = LETTER_Z - 130
export const MOON = { z: SKY_Z - 190, y: 76, radius: 20 }

/** 0 on a phone held upright, 1 on a wide screen. */
export const wideness = (aspect) => Math.min(1, Math.max(0, (aspect - 0.6) / 0.75))
export const mix = (a, b, t) => a + (b - a) * t
export const clamp01 = (v) => Math.min(1, Math.max(0, v))
export const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Resting place of photo i. */
export function photoSpot(i, wide) {
  const side = i % 2 ? 1 : -1
  return {
    side,
    x: side * mix(0.3, 1.75, wide),
    y: Math.sin(i * 2.4) * mix(0.12, 0.28, wide) + mix(0.25, 0, wide),
    z: photoZ(i),
    turn: -side * mix(0.1, 0.3, wide),
  }
}
