import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { quality } from '../lib/device'
import { journey } from '../lib/journey'
import { GALAXY_Z } from './layout'
import { additive, col, geometry, glowMaterial, OUTPUT, random } from './shared'

const ARMS = 4
const RADIUS = 11

/** The opening galaxy: one point of light that unwinds into a spiral. */
export default function GalaxyScene() {
  const group = useRef()

  const { geo, mat } = useMemo(() => {
    const n = quality.galaxy
    const rnd = random(21)
    const data = new Float32Array(n * 4) // radius, angle, height, seed
    const color = new Float32Array(n * 3)
    const stops = [col('#fff0d8'), col('#ffc3a0'), col('#f07fae'), col('#9b74f2'), col('#5b46c9')]
    const c = new THREE.Color()
    const spread = () => (rnd() - 0.5) * (rnd() - 0.5) * 4 // clustered around 0
    for (let i = 0; i < n; i++) {
      const r = rnd() ** 1.7 * RADIUS
      const arm = ((i % ARMS) / ARMS) * Math.PI * 2
      const loose = i % 5 === 0 ? 1 : 0.32
      data[i * 4] = Math.max(0.02, r + spread() * 0.5)
      data[i * 4 + 1] = arm + r * 0.52 + spread() * loose * (1.6 - r * 0.06)
      data[i * 4 + 2] = spread() * (0.75 * Math.exp(-r * 0.34) + 0.12)
      data[i * 4 + 3] = rnd()
      const k = Math.min(3.999, (r / RADIUS) * 4 + rnd() * 0.5)
      c.lerpColors(stops[Math.floor(k)], stops[Math.floor(k) + 1], k % 1)
      if (rnd() > 0.965) c.lerp(stops[0], 0.8)
      c.toArray(color, i * 3)
    }
    return {
      geo: geometry({ position: [new Float32Array(n * 3), 3], aData: [data, 4], aColor: [color, 3] }),
      mat: additive({
        uniforms: { uForm: { value: 0 }, uAlpha: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec4 aData;
          attribute vec3 aColor;
          uniform float uTime, uPx, uForm, uAlpha;
          varying vec3 vColor;
          varying float vA;
          void main() {
            float own = clamp(uForm * 1.5 - aData.x / ${RADIUS.toFixed(1)} * 0.5, 0.0, 1.0);
            float grow = 1.0 - pow(1.0 - own, 3.0);
            float r = aData.x * grow;
            float a = aData.y + uTime * (0.5 / (0.9 + aData.x * 0.55)) - (1.0 - grow) * 7.0;
            vec3 p = vec3(cos(a) * r, aData.z * grow + sin(uTime * 0.4 + aData.w * 6.28) * 0.04, sin(a) * r);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float dist = max(0.2, -mv.z);
            float big = pow(aData.w, 14.0);
            gl_PointSize = clamp((0.035 + big * 0.16) * uPx / dist, 1.0, 64.0);
            float tw = 0.7 + 0.3 * sin(uTime * (1.0 + aData.w * 2.0) + aData.w * 40.0);
            vA = uAlpha * tw * smoothstep(0.0, 0.12, uForm) * smoothstep(0.2, 1.4, dist) * (0.5 + 0.5 * big);
            vColor = aColor;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vColor * 1.35, exp(-d * d * 4.0) * smoothstep(1.0, 0.6, d) * vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])

  const core = useMemo(() => glowMaterial('#ffd9b0', { power: 3.2, strength: 1.3 }), [])
  const halo = useMemo(() => glowMaterial('#c25a9a', { power: 2.4, strength: 0.7 }), [])

  // Star streaks for the flight into the hero.
  const warp = useMemo(() => {
    const n = quality.high ? 900 : 420
    const rnd = random(8)
    const position = new Float32Array(n * 6)
    const end = new Float32Array(n * 2)
    const color = new Float32Array(n * 6)
    const palette = [col('#fff1e6'), col('#f7a8c4'), col('#b9a2ff'), col('#f5cf8e')]
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283
      const r = 1.2 + rnd() * 13
      const p = [Math.cos(a) * r, Math.sin(a) * r, 4 + rnd() * (GALAXY_Z + 6)]
      position.set([...p, ...p], i * 6)
      end[i * 2 + 1] = 1
      const c = palette[i % 4]
      color.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6)
    }
    return {
      geo: geometry({ position: [position, 3], aEnd: [end, 1], aColor: [color, 3] }),
      mat: additive({
        uniforms: { uSpeed: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aEnd;
          attribute vec3 aColor;
          uniform float uSpeed;
          varying vec3 vColor;
          varying float vA;
          void main() {
            vec3 p = position;
            p.z -= aEnd * uSpeed * 9.0;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            vA = uSpeed * (1.0 - aEnd) * 0.9;
            vColor = aColor;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA;
          void main() {
            gl_FragColor = vec4(vColor * 1.6, vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])

  useFrame(() => {
    const e = journey.enter
    group.current.visible = e < 0.98
    mat.uniforms.uForm.value = journey.form
    mat.uniforms.uAlpha.value = 1 - THREE.MathUtils.smoothstep(e, 0.55, 0.95)
    const f = journey.form
    core.uniforms.uAlpha.value = f * (1 - THREE.MathUtils.smoothstep(e, 0.1, 0.3))
    halo.uniforms.uAlpha.value = f * 0.5 * (1 - THREE.MathUtils.smoothstep(e, 0.05, 0.28))
    warp.mat.uniforms.uSpeed.value = Math.sin(Math.min(1, e) * Math.PI) ** 1.6
  })

  return (
    <group ref={group}>
      <group position={[0, 0, GALAXY_Z]} rotation={[0.12, 0, 0.16]}>
        <points geometry={geo} material={mat} frustumCulled={false} />
        <mesh material={halo} scale={15}>
          <planeGeometry />
        </mesh>
        <mesh material={core} scale={5.5}>
          <planeGeometry />
        </mesh>
      </group>
      <lineSegments geometry={warp.geo} material={warp.mat} frustumCulled={false} />
    </group>
  )
}
