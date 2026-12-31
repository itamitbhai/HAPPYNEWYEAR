import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { sfx } from '../lib/audio'
import { quality } from '../lib/device'
import { journey, onFirework } from '../lib/journey'
import { col, ember, EMBER_OUTPUT, geometry, globals } from './shared'

const SHELLS = quality.high ? 22 : 14
const SPARKS = quality.high ? 130 : 80
const TRAIL = quality.high ? 7 : 5
const PER = SPARKS * TRAIL
const SCHEMES = {
  gold: ['#ffa726', '#ffc861', '#ff8a1a'],
  blush: ['#ff6fa3', '#ffb3cb', '#ff4a80'],
  lavender: ['#9c78ff', '#cdb8ff', '#7a50ff'],
}

/**
 * Fireworks as pure maths: each spark's flight is solved in the vertex shader
 * from its launch time, so a full sky costs the CPU nothing per frame.
 */
export default function FireworksScene() {
  const { camera } = useThree()

  const { geo, mat, launch } = useMemo(() => {
    const n = SHELLS * PER
    const velocity = new Float32Array(n * 3)
    const origin = new Float32Array(n * 3)
    const color = new Float32Array(n * 3)
    const life = Float32Array.from({ length: n * 4 }, (_, i) => [-100, 1, 0, 0][i % 4]) // born, duration, lag, seed
    const geo = geometry({ position: [origin, 3], aVelocity: [velocity, 3], aColor: [color, 3], aLife: [life, 4] })
    for (const name of Object.keys(geo.attributes)) geo.attributes[name].setUsage(THREE.DynamicDrawUsage)
    const mat = ember({
      vertexShader: /* glsl */ `
        attribute vec3 aVelocity, aColor;
        attribute vec4 aLife;
        uniform float uTime, uPx, uLite;
        varying vec3 vColor;
        varying float vA;
        void main() {
          float age = uTime - aLife.x - aLife.z;
          float k = age / aLife.y;
          if (age < 0.0 || k > 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            return;
          }
          // drag slows the burst, then gravity takes the embers
          float drag = 1.9;
          vec3 p = position + aVelocity * (1.0 - exp(-drag * age)) / drag;
          p.y -= 1.5 * age * age;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float tail = aLife.z / 0.3;
          gl_PointSize = clamp((0.62 - 0.4 * tail) * (1.0 - k * 0.55) * uPx / max(1.0, -mv.z), 1.2, 48.0);
          float flicker = k > 0.45 ? 0.55 + 0.45 * sin(uTime * 34.0 + aLife.w * 90.0) : 1.0;
          vA = pow(1.0 - k, 1.3) * (1.0 - tail * 0.8) * flicker * (1.0 - 0.35 * uLite);
          vColor = mix(vec3(1.0, 0.9, 0.7) * 1.4, aColor, smoothstep(0.0, 0.1, k));
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vColor * 1.25, exp(-d * d * 4.0) * smoothstep(1.0, 0.7, d) * vA);
          ${EMBER_OUTPUT}
        }`,
    })

    let shell = 0
    const c = new THREE.Color()
    const v = new THREE.Vector3()
    const launch = (at, { power = 12, scheme = 'gold', shape = 'sphere', delay = 0, duration = 2.1 } = {}) => {
      const base = shell * PER
      shell = (shell + 1) % SHELLS
      const now = globals.uTime.value + delay
      const tones = SCHEMES[scheme]
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
      const ringTilt = Math.random() * 3
      for (let i = 0; i < SPARKS; i++) {
        let speed = shape === 'rocket' ? power : power * (0.72 + Math.random() * 0.34)
        if (shape === 'heart') {
          const a = (i / SPARKS) * Math.PI * 2
          const x = 16 * Math.sin(a) ** 3
          const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)
          v.set(0, 0, 0).addScaledVector(right, x / 15).addScaledVector(up, (y + 2) / 15)
          speed = power * (i % 3 ? 1 : 0.5 + Math.random() * 0.5)
        } else if (shape === 'rocket') {
          v.set((Math.random() - 0.5) * 0.012, 1, 0)
          speed = power
        } else {
          v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize()
          if (shape === 'ring' && i % 3) {
            const a = (i / SPARKS) * Math.PI * 2
            v.set(Math.cos(a), Math.sin(a) * Math.cos(ringTilt) * 0.7, Math.sin(a) * Math.sin(ringTilt)).normalize()
            speed = power * 1.12
          }
        }
        c.copy(col(tones[Math.floor(Math.random() * tones.length)]))
        if (shape === 'rocket') c.multiplyScalar(0.3)
        const seed = Math.random()
        const lasts = duration * (0.7 + Math.random() * 0.4)
        for (let k = 0; k < TRAIL; k++) {
          const j = base + i * TRAIL + k
          at.toArray(origin, j * 3)
          velocity.set([v.x * speed, v.y * speed, v.z * speed], j * 3)
          c.toArray(color, j * 3)
          // uneven spacing turns a row of beads into a streak
          const lag = shape === 'rocket' ? Math.random() ** 1.5 * 0.29 : ((k + (k ? Math.random() * 0.9 : 0)) / TRAIL) * 0.3
          const lit = shape !== 'rocket' || i % 4 === 0
          life.set([lit ? now : -100, lit ? lasts : 1, lag, seed], j * 4)
        }
      }
      for (const name of ['position', 'aVelocity', 'aColor', 'aLife']) {
        const a = geo.attributes[name]
        a.addUpdateRange(base * a.itemSize, PER * a.itemSize)
        a.needsUpdate = true
      }
    }
    return { geo, mat, launch }
  }, [camera])

  useEffect(
    () =>
      onFirework((x, y, { rocket = false, distance = 62, ...options }) => {
        const at = new THREE.Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(distance).add(camera.position)
        const loud = Math.min(1, (options.power ?? 12) / 15)
        if (!rocket) {
          launch(at, options)
          sfx.firework(loud)
          return
        }
        // climb for a moment first, then open exactly where it was aimed
        const climb = 0.95
        const speed = 30
        const rise = (speed * (1 - Math.exp(-1.9 * climb))) / 1.9 - 1.5 * climb * climb
        launch(at.clone().setY(at.y - rise), { power: speed, shape: 'rocket', scheme: 'gold', duration: climb })
        launch(at, { ...options, delay: climb })
        setTimeout(() => sfx.firework(loud), climb * 1000)
      }),
    [camera, launch],
  )

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={9} />
}

/** Golden rain that falls past the camera when a wish is made. */
export function GoldenRain() {
  const { geo, mat } = useMemo(() => {
    const n = quality.high ? 900 : 380
    return {
      geo: geometry({ position: [Float32Array.from({ length: n * 3 }, Math.random), 3], aSeed: [Float32Array.from({ length: n }, Math.random), 1] }),
      mat: ember({
        uniforms: { uGold: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime, uPx, uGold;
          varying float vA;
          void main() {
            vec3 box = vec3(34.0, 20.0, 18.0);
            vec3 p = (position - 0.5) * box;
            p.y = mod(p.y - uTime * (0.9 + aSeed * 1.5), box.y) - box.y * 0.5;
            p.x += sin(uTime * (0.8 + aSeed) + aSeed * 40.0) * 0.5;
            p.z -= 13.0;
            vec4 mv = vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            // flakes flash as they tumble
            float turn = abs(sin(uTime * (2.0 + aSeed * 4.0) + aSeed * 60.0));
            gl_PointSize = clamp((0.07 + aSeed * 0.1) * uPx / -mv.z, 1.0, 50.0);
            vA = uGold * step(aSeed, uGold * 1.2) * (0.3 + pow(turn, 5.0));
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.66, 0.24) * 1.7, exp(-d * d * 4.5) * smoothstep(1.0, 0.7, d) * vA);
            ${EMBER_OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uGold.value = journey.gold
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={60} />
}
