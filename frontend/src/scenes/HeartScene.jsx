import { MeshTransmissionMaterial } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hero } from '../data/content'
import { quality, reducedMotion } from '../lib/device'
import { journey } from '../lib/journey'
import Butterflies from './Butterflies'
import { clamp01, mix, smooth, wideness } from './layout'
import { additive, col, geometry, globals, glowMaterial, heartGeometry, heartPoint, OUTPUT, random, STAR_COLORS } from './shared'

/** Half of the year, as light standing behind the glass so the heart bends it. */
function useNumerals(text) {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 720
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    const paint = () => {
      const c = canvas.getContext('2d')
      c.clearRect(0, 0, 1024, 720)
      c.font = '400 660px "Bodoni Moda Variable"'
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      const g = c.createLinearGradient(0, 120, 0, 640)
      g.addColorStop(0, '#fff6ea')
      g.addColorStop(0.55, '#ffe3c4')
      g.addColorStop(1, '#eeb4b4')
      c.fillStyle = g
      const fit = Math.min(1, 980 / c.measureText(text).width)
      c.setTransform(fit, 0, 0, 1, 512, 0)
      c.fillText(text, 0, 600)
      c.setTransform(1, 0, 0, 1, 0, 0)
      texture.needsUpdate = true
    }
    document.fonts.load('400 660px "Bodoni Moda Variable"', text).then(paint, paint)
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0 })
    return material
  }, [text])
}

/** Phones get hand-written glass: the same look for a fraction of the cost. */
function useLightGlass() {
  return useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        uniforms: { uTime: globals.uTime, uAlpha: { value: 1 }, uPulse: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec3 vN, vV;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalMatrix * normal;
            vV = -mv.xyz;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN, vV;
          uniform float uTime, uAlpha, uPulse;
          // a small photo studio: two softboxes, a rim light and a plum backdrop
          vec3 studio(vec3 d) {
            vec3 c = mix(vec3(0.10, 0.02, 0.12), vec3(0.30, 0.10, 0.34), smoothstep(-0.8, 0.9, d.y));
            c += vec3(1.0, 0.88, 0.80) * 3.2 * smoothstep(0.24, 0.0, abs(d.x + 0.55)) * smoothstep(0.62, 0.25, abs(d.y - 0.35)) * step(0.0, d.z);
            c += vec3(1.0, 0.55, 0.75) * 2.2 * smoothstep(0.16, 0.0, abs(d.x - 0.72)) * smoothstep(0.7, 0.2, abs(d.y));
            c += vec3(0.68, 0.58, 1.0) * 1.6 * smoothstep(0.25, 0.0, abs(d.y + 0.7));
            return c;
          }
          void main() {
            vec3 v = normalize(vV);
            vec3 n = normalize(vN);
            float side = gl_FrontFacing ? 1.0 : -1.0;
            n *= side;
            float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.6);
            vec3 refl = studio(reflect(-v, n));
            vec3 refr = vec3(studio(refract(-v, n, 0.80)).r, studio(refract(-v, n, 0.77)).g, studio(refract(-v, n, 0.74)).b);
            vec3 rim = mix(vec3(1.0, 0.42, 0.66), vec3(1.0, 0.82, 0.62), n.y * 0.5 + 0.5);
            vec3 c = refl * (0.12 + f) + refr * 0.22 + rim * f * (0.9 + uPulse * 0.5);
            float a = clamp(0.16 + f * 0.85 + dot(refl, vec3(0.33)) * 0.18, 0.0, 1.0);
            if (side < 0.0) { c *= 0.5; a *= 0.5; }
            gl_FragColor = vec4(c, a * uAlpha);
            ${OUTPUT}
          }`,
      }),
    [],
  )
}

function Sparks() {
  const { geo, mat } = useMemo(() => {
    const n = quality.heartSparks
    const rnd = random(31)
    const position = new Float32Array(n * 3)
    const seed = new Float32Array(n * 2)
    const color = new Float32Array(n * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      v.set(rnd() * 2 - 1, rnd() * 2 - 1, (rnd() * 2 - 1) * 0.8).normalize()
      heartPoint(v.x, v.y, v.z, v).toArray(position, i * 3)
      seed.set([rnd(), rnd()], i * 2)
      STAR_COLORS[1 + Math.floor(rnd() * 4)].toArray(color, i * 3)
    }
    return {
      geo: geometry({ position: [position, 3], aSeed: [seed, 2], aColor: [color, 3] }),
      mat: additive({
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec2 aSeed;
          attribute vec3 aColor;
          uniform float uTime, uPx, uAlpha;
          varying vec3 vColor;
          varying float vA;
          void main() {
            float life = fract(uTime * (0.07 + aSeed.y * 0.08) + aSeed.x);
            vec3 out_ = normalize(position + vec3(0.0, 0.001, 0.0));
            vec3 p = position + out_ * life * (0.35 + aSeed.y * 1.3);
            p.y += life * life * 0.9;
            p.xz += 0.12 * vec2(sin(uTime + aSeed.x * 30.0), cos(uTime * 0.8 + aSeed.y * 30.0)) * life;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((0.045 + aSeed.y * 0.05) * (1.0 - life * 0.5) * uPx / max(0.3, -mv.z), 1.0, 60.0);
            vA = uAlpha * smoothstep(0.0, 0.12, life) * (1.0 - life) * smoothstep(0.5, 1.5, -mv.z);
            vColor = aColor;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vColor * 1.9, exp(-d * d * 5.0) * smoothstep(1.0, 0.7, d) * vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uAlpha.value = journey.bloomHeart
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />
}

const YEAR = String(hero.year)
const HALF = Math.ceil(YEAR.length / 2)

export default function HeartScene() {
  const root = useRef()
  const heart = useRef()
  const left = useRef()
  const right = useRef()
  const glass = useRef()
  const { size } = useThree()
  const geo = useMemo(() => heartGeometry(quality.high ? 160 : 96), [])
  const ember = useMemo(() => glowMaterial('#ffb0c6', { power: 2.6, strength: 1 }), [])
  const aura = useMemo(() => glowMaterial('#8f3a80', { power: 2, strength: quality.high ? 0.7 : 0.3 }), [])
  const lightGlass = useLightGlass()
  const leftMat = useNumerals(YEAR.slice(0, HALF))
  const rightMat = useNumerals(YEAR.slice(HALF))
  const spin = useMemo(() => ({ x: 0, y: 0 }), [])

  useEffect(() => () => geo.dispose(), [geo])

  useFrame((_, delta) => {
    const cam = journey.cam
    const show = journey.enter > 0.3 && cam < 1.75
    root.current.visible = show || journey.warmup === true
    if (!show) return
    const t = globals.uTime.value
    const aspect = size.width / size.height
    const wide = wideness(aspect)
    const born = journey.bloomHeart

    // lub-dub: two soft beats, then rest
    const beat = (t * 0.42) % 1
    const pulse = Math.exp(-(((beat - 0.12) / 0.055) ** 2)) + 0.6 * Math.exp(-(((beat - 0.32) / 0.07) ** 2))

    const dt = Math.min(delta, 0.05)
    spin.x = THREE.MathUtils.damp(spin.x, journey.pointer.y * -0.22, 2.5, dt)
    spin.y = THREE.MathUtils.damp(spin.y, journey.pointer.x * 0.45, 2.5, dt)
    const h = heart.current
    // Rocks slowly through a wide arc, so its silhouette stays a heart.
    h.rotation.set(spin.x, (reducedMotion ? 0.15 : Math.sin(t * 0.32) * 0.62) + spin.y + (1 - born) * 3.2, Math.sin(t * 0.21) * 0.04)
    h.scale.setScalar(mix(1.34, 1.52, wide) * Math.max(0.001, born) * (1 + pulse * 0.022))
    h.position.y = mix(0.55, 0.1, wide) + Math.sin(t * 0.6) * 0.06

    ember.uniforms.uAlpha.value = born * (0.42 + pulse * 0.26)
    aura.uniforms.uAlpha.value = born * (0.42 + pulse * 0.08)
    lightGlass.uniforms.uAlpha.value = clamp01(born * 1.4)
    lightGlass.uniforms.uPulse.value = pulse

    // The numerals part like curtains as we approach.
    const leaving = smooth(0.35, 1.3, cam)
    const visible = 0.828 * (mix(12.6, 9, wide) + 1.5) * aspect
    const w = mix(visible * 0.44, Math.min(5.3, visible * 0.32), wide)
    const x = mix(w * 0.366, w * 0.5 + 0.92, wide) + leaving * 5
    const y = mix(-1.62, 0.1, wide)
    const opacity = smooth(0.35, 1, born) * (1 - leaving)
    left.current.scale.set(w, w * 0.703, 1)
    right.current.scale.set(w, w * 0.703, 1)
    left.current.position.set(-x - (1 - born) * 2, y, -1.5)
    right.current.position.set(x + (1 - born) * 2, y, -1.5)
    leftMat.opacity = rightMat.opacity = opacity
  })

  return (
    <group ref={root} visible={false}>
      <mesh material={aura} position={[0, 0, -3]} scale={13} renderOrder={-10}>
        <planeGeometry />
      </mesh>
      <mesh ref={left} material={leftMat} renderOrder={-5}>
        <planeGeometry />
      </mesh>
      <mesh ref={right} material={rightMat} renderOrder={-5}>
        <planeGeometry />
      </mesh>
      <group ref={heart}>
        <mesh material={ember} position={[0, 0.02, -0.1]} scale={2.3} renderOrder={-2}>
          <planeGeometry />
        </mesh>
        {quality.high ? (
          <mesh geometry={geo}>
            <MeshTransmissionMaterial
              ref={glass}
              samples={5}
              resolution={512}
              thickness={0.75}
              ior={1.24}
              roughness={0.02}
              chromaticAberration={0.32}
              anisotropicBlur={0.08}
              distortion={0.12}
              distortionScale={0.35}
              temporalDistortion={0.06}
              clearcoat={1}
              clearcoatRoughness={0.05}
              color="#ffe9f1"
              attenuationColor={col('#ff9fc0')}
              attenuationDistance={5}
              envMapIntensity={1.1}
            />
          </mesh>
        ) : (
          <mesh geometry={geo} material={lightGlass} />
        )}
        <Sparks />
      </group>
      <Butterflies
        count={Math.round(quality.butterflies * 0.5)}
        center={[0, 0.1, 0]}
        spread={[3.7, 1.7, 2.4]}
        size={0.23}
        seed={4}
        getAlpha={() => smooth(0.5, 1, journey.bloomHeart) * (1 - smooth(1.2, 1.6, journey.cam))}
      />
    </group>
  )
}
