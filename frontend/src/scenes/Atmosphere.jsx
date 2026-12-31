import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { quality } from '../lib/device'
import { journey } from '../lib/journey'
import { additive, cloudTexture, col, geometry, globals, OUTPUT, random, STAR_COLORS } from './shared'

/* Light in each chapter: sky above, middle, below, and the glow that tints the
   nebula. `clouds` is how much nebula there is, `stars` how bright the stars. */
const mood = (at, top, mid, low, glow, dir, clouds, stars) => ({
  at,
  top: col(top),
  mid: col(mid),
  low: col(low),
  glow: col(glow),
  dir: new THREE.Vector3(...dir).normalize(),
  clouds,
  stars,
})
const MOODS = [
  mood(0, '#0d0720', '#27123f', '#12071f', '#7b3a74', [0, -0.1, -1], 0.7, 1), // hero
  mood(1, '#120a2a', '#3a1850', '#1c0a2b', '#a04f7c', [0, 0, -1], 0.85, 1),
  mood(2, '#150b2c', '#331a4b', '#1d0b26', '#a0647c', [0.5, 0.1, -1], 0.75, 0.8), // gallery
  mood(3, '#110922', '#2b1238', '#16081c', '#84405f', [-0.4, 0.1, -1], 0.6, 0.7),
  mood(4, '#07030e', '#12061a', '#09030e', '#4d1a40', [0, 0.2, -1], 0.42, 0.55), // story
  mood(5, '#0b0412', '#200a22', '#0f0412', '#6e2142', [0, 0, -1], 0.5, 0.5),
  mood(6, '#0a0410', '#1f0a1e', '#0d0410', '#6a1e3c', [0, 0, -1], 0.5, 0.45), // letter
  mood(7, '#0a0618', '#1b0f33', '#0d0618', '#4a2d6e', [0, 0.4, -1], 0.5, 0.8),
  mood(8, '#080618', '#1c1440', '#3a2050', '#5a3f8f', [0.3, 0.4, -1], 0.5, 1.15), // sky
  mood(10, '#090720', '#241646', '#5a2f5c', '#6e4486', [0.3, 0.35, -1], 0.45, 1), // field
]
const WARM = mood(0, '#2c0f20', '#5c2438', '#341224', '#dc8468', [0, 0.05, -1], 0.75, 0.3)

function Dome() {
  const mesh = useRef()
  const { material, now } = useMemo(() => {
    const now = mood(0, '#000', '#000', '#000', '#000', [0, 0, -1], 0, 0)
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTime: globals.uTime,
        uNoise: { value: cloudTexture() },
        uTop: { value: now.top },
        uMid: { value: now.mid },
        uLow: { value: now.low },
        uGlow: { value: now.glow },
        uDir: { value: now.dir },
        uClouds: { value: 0 },
        uFade: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform sampler2D uNoise;
        uniform vec3 uTop, uMid, uLow, uGlow, uDir;
        uniform float uTime, uClouds, uFade;
        float cloud(vec3 d, float s) {
          vec3 w = abs(d) * abs(d);
          w /= w.x + w.y + w.z;
          return texture2D(uNoise, d.zy * s).r * w.x + texture2D(uNoise, d.xz * s).r * w.y + texture2D(uNoise, d.xy * s).r * w.z;
        }
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = mix(uLow, uMid, smoothstep(-0.4, 0.08, d.y));
          c = mix(c, uTop, smoothstep(0.02, 0.8, d.y));
          float a = cloud(d + uTime * 0.0016, 0.42);
          float b = cloud(d + a * 0.35, 0.95);
          float n = smoothstep(0.4, 0.78, a * 0.55 + b * 0.5);
          c += uGlow * n * n * uClouds * (0.35 + 0.9 * b);
          c *= 1.0 - (1.0 - n) * 0.3 * uClouds;
          float g = max(dot(d, normalize(uDir)), 0.0);
          c += uGlow * (pow(g, 5.0) * 0.28 + pow(g, 24.0) * 0.22) * uClouds;
          gl_FragColor = vec4(c * uFade, 1.0);
          ${OUTPUT}
        }`,
    })
    return { material, now }
  }, [])

  useFrame(() => {
    const p = journey.cam
    let i = 0
    while (i < MOODS.length - 2 && p > MOODS[i + 1].at) i++
    const a = MOODS[i]
    const b = MOODS[i + 1]
    const f = THREE.MathUtils.clamp((p - a.at) / (b.at - a.at), 0, 1)
    for (const key of ['top', 'mid', 'low', 'glow']) now[key].lerpColors(a[key], b[key], f).lerp(WARM[key], journey.warm)
    now.dir.lerpVectors(a.dir, b.dir, f)
    now.stars = THREE.MathUtils.lerp(THREE.MathUtils.lerp(a.stars, b.stars, f), WARM.stars, journey.warm)
    const u = material.uniforms
    u.uClouds.value = THREE.MathUtils.lerp(THREE.MathUtils.lerp(a.clouds, b.clouds, f), WARM.clouds, journey.warm)
    u.uFade.value = journey.form * (0.42 + 0.58 * journey.enter)
    journey.starlight = now.stars * journey.form
  }, -5)

  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={-100}>
      <sphereGeometry args={[10, 48, 32]} />
    </mesh>
  )
}

/** The far sky. It travels with the camera, so it is always out of reach. */
function Stars() {
  const { geo, mat } = useMemo(() => {
    const n = quality.stars
    const rnd = random(3)
    const position = new Float32Array(n * 3)
    const color = new Float32Array(n * 3)
    const data = new Float32Array(n * 2)
    const v = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1)
      // a loose band across the sky, like our own galaxy seen from inside
      if (i % 3 === 0) v.y = v.x * 0.45 + (rnd() - 0.5) * 0.35
      v.normalize().toArray(position, i * 3)
      STAR_COLORS[Math.floor(rnd() * STAR_COLORS.length)].toArray(color, i * 3)
      data[i * 2] = 0.55 + rnd() ** 9 * 3.4
      data[i * 2 + 1] = rnd() * 6.28
    }
    return {
      geo: geometry({ position: [position, 3], aColor: [color, 3], aData: [data, 2] }),
      mat: additive({
        depthTest: true,
        uniforms: { uGain: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute vec2 aData;
          uniform float uTime, uPx, uGain;
          varying vec3 vColor;
          varying float vA;
          void main() {
            vec4 mv = vec4(mat3(viewMatrix) * position * 700.0, 1.0);
            gl_Position = projectionMatrix * mv;
            float tw = 0.72 + 0.28 * sin(uTime * (0.5 + fract(aData.y * 7.0) * 1.6) + aData.y);
            gl_PointSize = max(1.4, aData.x * uPx * 0.0027);
            vA = tw * uGain * min(1.0, 0.45 + aData.x * 0.3);
            vColor = aColor;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = exp(-d * d * 4.5) * smoothstep(1.0, 0.7, d);
            gl_FragColor = vec4(vColor * 1.5, a * vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uGain.value = journey.starlight ?? 0
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={-90} />
}

/**
 * Dust that wraps around the camera forever. Specks away from the focal plane
 * swell and soften like out-of-focus highlights: depth of field for free.
 */
function Dust() {
  const { geo, mat } = useMemo(() => {
    const n = quality.dust
    const rnd = random(5)
    const position = Float32Array.from({ length: n * 3 }, rnd)
    const color = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) STAR_COLORS[1 + Math.floor(rnd() * 4)].toArray(color, i * 3)
    return {
      geo: geometry({ position: [position, 3], aColor: [color, 3], aSeed: [Float32Array.from({ length: n }, rnd), 1] }),
      mat: additive({
        uniforms: { uGain: { value: 0 }, uTint: { value: col('#ffb070') }, uWarm: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 aColor;
          attribute float aSeed;
          uniform vec3 uCam, uTint;
          uniform float uTime, uPx, uGain, uWarm;
          varying vec3 vColor;
          varying float vA, vSoft;
          const vec3 BOX = vec3(26.0, 18.0, 30.0);
          void main() {
            float s = aSeed * 6.2832;
            vec3 p = position * BOX;
            p += vec3(sin(uTime * 0.13 + s), uTime * (0.05 + aSeed * 0.1) + sin(uTime * 0.2 + s * 2.0) * 0.4, cos(uTime * 0.11 + s));
            p = mod(p - uCam + BOX * 0.5, BOX) - BOX * 0.5;
            vec4 mv = viewMatrix * vec4(p + uCam, 1.0);
            gl_Position = projectionMatrix * mv;
            float dist = max(0.1, -mv.z);
            float blur = clamp(abs(dist - 7.0) / 6.0, 0.0, 1.0);
            blur = dist < 7.0 ? blur : blur * 0.25;
            float size = (0.022 + aSeed * aSeed * 0.04) * (1.0 + blur * 5.0);
            gl_PointSize = clamp(size * uPx / dist, 1.0, 90.0);
            vA = (0.8 / (1.0 + blur * blur * 9.0)) * smoothstep(0.5, 1.6, dist) * smoothstep(15.0, 9.0, dist);
            vA *= uGain * (0.6 + 0.4 * sin(uTime * (0.6 + aSeed) + s));
            vSoft = blur;
            vColor = mix(aColor, uTint, uWarm * 0.75);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA, vSoft;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float sharp = exp(-d * d * 5.0);
            float bokeh = smoothstep(1.0, 0.82, d) * (0.55 + 0.45 * d);
            float a = mix(sharp, bokeh, vSoft) * vA;
            gl_FragColor = vec4(vColor * 1.25, a);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uGain.value = journey.enter
    mat.uniforms.uWarm.value = journey.warm
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={50} />
}

export default function Atmosphere() {
  return (
    <>
      <Dome />
      <Stars />
      <Dust />
    </>
  )
}
