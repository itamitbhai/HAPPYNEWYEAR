/** What this device can comfortably handle. `?quality=low|high` overrides it. */
const mq = (q) => typeof matchMedia !== 'undefined' && matchMedia(q).matches

const forced = new URLSearchParams(location.search).get('quality')
const touch = mq('(pointer: coarse)')
const cores = navigator.hardwareConcurrency || 8
const memory = navigator.deviceMemory || 8

export const reducedMotion = mq('(prefers-reduced-motion: reduce)')
export const finePointer = mq('(hover: hover) and (pointer: fine)')

export const high = forced ? forced === 'high' : !touch && cores > 4 && memory > 4 && innerWidth > 760

export const quality = {
  high,
  dpr: high ? [1, 1.75] : [1, 1.5],
  galaxy: high ? 26000 : 9000,
  stars: high ? 5200 : 2600,
  dust: high ? 900 : 380,
  story: high ? 9000 : 4200,
  heartSparks: high ? 420 : 180,
  butterflies: high ? 22 : 12,
  lanterns: high ? 46 : 22,
  flowers: high ? 820 : 340,
  grass: high ? 16000 : 5200,
  fireflies: high ? 260 : 110,
}

export const webgl = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()
