import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { reducedMotion } from '../lib/device'
import { CHAPTERS, journey } from '../lib/journey'
import { GALAXY_Z, LETTER_Z, mix, PHOTOS, photoSpot, SKY_Z, smooth, STORY_Z, wideness } from './layout'
import { globals } from './shared'

/** Aim by angle instead of by point. */
const aim = (P, L, pitch, yaw = 0, reach = 60) =>
  L.set(P.x + Math.sin(yaw) * reach, P.y + Math.tan(pitch) * reach, P.z - reach)

/** Where the camera stands, and what it looks at, `p` of the way through chapter `i`. */
function chapterPose(i, p, wide, t, P, L) {
  switch (CHAPTERS[i]) {
    case 'hero': {
      const low = mix(-1.15, -0.95, wide)
      P.set(0, low * (1 - p), mix(12.6, 9, wide) - p * 2.4)
      L.set(0, low * (1 - p), 0)
      break
    }
    case 'gallery': {
      // Linger at every photograph, glide between them.
      const f = p * (PHOTOS - 1)
      const k = Math.min(Math.floor(f), Math.max(0, PHOTOS - 2))
      const e = smooth(0.22, 0.86, f - k)
      const a = photoSpot(k, wide)
      const b = photoSpot(Math.min(k + 1, PHOTOS - 1), wide)
      const back = mix(8.6, 5.4, wide)
      const drift = Math.sin(e * Math.PI) * 0.5 * wide
      P.set(mix(a.x, b.x, e) * 0.42 + drift * a.side, mix(a.y, b.y, e) * 0.4, mix(a.z, b.z, e) + back)
      L.set(mix(a.x, b.x, e) * 0.62, mix(a.y, b.y, e) * 0.9 - mix(0.25, 0, wide), mix(a.z, b.z, e))
      break
    }
    case 'story': {
      const a = (p - 0.5) * 0.9
      const d = mix(21, 13.5, wide)
      P.set(Math.sin(a) * 3.4, -1.1 + Math.sin(p * Math.PI) * 0.6, STORY_Z + d)
      L.set(0, mix(-2.6, -1.75, wide), STORY_Z)
      break
    }
    case 'letter': {
      const d = mix(12.4, 8.4, wide)
      const o = journey.open
      P.set(Math.sin((p - 0.5) * 1.1) * 1.5 * (1 - o), mix(0.5, 1.25, o), LETTER_Z + mix(d, mix(6.4, 4.1, wide), o))
      L.set(0, mix(mix(-0.75, -0.62, wide), 1.25, o), LETTER_Z)
      break
    }
    case 'sky': {
      const w = journey.wish
      P.set(0, 13 + p * 1.5 + w * 10, SKY_Z + 30)
      aim(P, L, mix(0.2, 0.23, wide) + w * 0.3, Math.sin(t * 0.05) * 0.03)
      break
    }
    default: {
      P.set(Math.sin(t * 0.07) * 0.8, 2.25 + Math.sin(t * 0.11) * 0.12, SKY_Z + 30 - journey.flowers * 1.6)
      aim(P, L, mix(0.02, 0.035, wide), Math.sin(t * 0.05) * 0.03)
    }
  }
}

const A = { P: new THREE.Vector3(), L: new THREE.Vector3() }
const B = { P: new THREE.Vector3(), L: new THREE.Vector3() }

/** The flight itself. Each leg between chapters has its own way of moving. */
function flightPose(pos, wide, t, P, L) {
  const i = Math.min(CHAPTERS.length - 1, Math.floor(pos / 2))
  const f = pos - i * 2
  if (f <= 1 || i === CHAPTERS.length - 1) {
    chapterPose(i, Math.min(1, f), wide, t, P, L)
    return 0
  }
  const s = f - 1
  const e = s * s * (3 - 2 * s)
  chapterPose(i, 1, wide, t, A.P, A.L)
  chapterPose(i + 1, 0, wide, t, B.P, B.L)
  P.lerpVectors(A.P, B.P, e)
  L.lerpVectors(A.L, B.L, e)
  const hump = Math.sin(e * Math.PI)
  switch (CHAPTERS[i]) {
    case 'hero': // straight through the heart
      P.x = mix(0, B.P.x, smooth(0.5, 1, e))
      return hump * 0.12
    case 'gallery': // sink away from the photographs, into the dark
      P.y -= hump * 4.5
      L.y -= hump * 6
      return -hump * 0.32
    case 'story': // chase the little heart as it weaves ahead
      P.x += Math.sin(e * Math.PI * 2) * 3.2
      L.x += Math.sin(e * Math.PI * 2 + 0.6) * 2.4
      return Math.sin(e * Math.PI * 2) * 0.16
    case 'letter': // lift off
      P.y = mix(A.P.y, B.P.y, smooth(0, 0.55, s))
      L.y += hump * 14
      return 0
    default:
      return 0
  }
}

export default function CameraRig() {
  const { camera, gl, size } = useThree()
  const s = useMemo(
    () => ({ P: new THREE.Vector3(), L: new THREE.Vector3(), I: new THREE.Vector3(), look: new THREE.Vector3(), px: 0, py: 0, roll: 0, veil: -1 }),
    [],
  )

  useEffect(() => {
    const move = (e) => {
      journey.pointer.x = (e.clientX / innerWidth) * 2 - 1
      journey.pointer.y = -((e.clientY / innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => window.removeEventListener('pointermove', move)
  }, [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    globals.uTime.value += reducedMotion ? dt * 0.25 : dt
    const t = globals.uTime.value
    const wide = wideness(size.width / size.height)

    if (reducedMotion) {
      // No flying: stand in each chapter and cut to the next.
      const i = Math.floor((journey.pos + 0.5) / 2)
      const p = Math.min(1, Math.max(0, journey.pos - i * 2))
      journey.cam = i * 2 + (CHAPTERS[i] === 'gallery' ? Math.round(p * (PHOTOS - 1)) / Math.max(1, PHOTOS - 1) : 0.5)
    } else {
      journey.cam = THREE.MathUtils.damp(journey.cam, journey.pos, 5.5, dt)
      if (Math.abs(journey.cam - journey.pos) < 1e-5) journey.cam = journey.pos
    }

    s.roll = flightPose(journey.cam, wide, t, s.P, s.L)

    // The opening shot, and the plunge through the galaxy's core.
    const e = journey.enter
    if (e < 1) {
      const orbit = Math.sin(t * 0.08) * 1.6
      s.I.set(orbit, mix(7, 5.4, wide), GALAXY_Z + mix(24, 15.5, wide) - journey.form * 1.5)
      const y = mix(s.I.y, s.P.y * smooth(0.45, 1, e), smooth(0, 0.24, e))
      s.P.lerpVectors(s.I, s.P, e)
      s.P.y = y
      s.I.set(0, 0, GALAXY_Z)
      s.L.lerpVectors(s.I, s.L, smooth(0, 0.3, e))
      s.roll += Math.sin(e * Math.PI) * 0.5
    }

    // A breath of parallax from the pointer.
    s.px = THREE.MathUtils.damp(s.px, journey.pointer.x, 2.4, dt)
    s.py = THREE.MathUtils.damp(s.py, journey.pointer.y, 2.4, dt)
    const sway = reducedMotion ? 0 : s.P.distanceTo(s.L) * 0.035
    camera.position.set(s.P.x + s.px * sway, s.P.y + s.py * sway * 0.6, s.P.z)
    camera.up.set(Math.sin(s.roll), Math.cos(s.roll), 0)
    camera.lookAt(s.L)

    const fov = 45 + Math.sin(Math.min(1, e) * Math.PI) * 42
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()

    globals.uCam.value.copy(camera.position)
    globals.uPx.value = size.height * gl.getPixelRatio() * 0.5 * camera.projectionMatrix.elements[5]

    // Passing through the glass: the whole screen blushes for a moment.
    const crossing = journey.cam > 1 && journey.cam < 2 ? Math.max(0, 1 - Math.abs(camera.position.z + 0.2) / 3.1) : 0
    const veil = Math.min(1, crossing * 1.5)
    if (veil !== s.veil) {
      s.veil = veil
      const el = document.getElementById('veil')
      if (el) el.style.opacity = veil.toFixed(3)
    }
  }, -10)

  return null
}
