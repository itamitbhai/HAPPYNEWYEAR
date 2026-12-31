import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import moonUrl from '../assets/moon.jpg'
import { quality } from '../lib/device'
import { journey } from '../lib/journey'
import { mix, MOON, SKY_Z, smooth, wideness } from './layout'
import { col, globals, glowMaterial, OUTPUT, random } from './shared'

/** The real Moon: NASA's Lunar Reconnaissance Orbiter colour map. */
function Moon() {
  const group = useRef()
  const { size } = useThree()
  const map = useTexture(moonUrl)
  const mat = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    // Drawn as a disc facing the camera and shaded as a sphere: always perfectly round.
    return new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uMap: { value: map } },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() {
          vP = position.xy * 2.0;
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += vP * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP;
        uniform sampler2D uMap;
        void main() {
          float r = length(vP);
          float a = clamp((1.0 - r) / fwidth(r) + 0.5, 0.0, 1.0);
          if (a <= 0.0) discard;
          vec3 n = vec3(vP, sqrt(max(0.0, 1.0 - r * r)));
          vec3 q = vec3(n.x * 0.966 - n.y * 0.259, n.x * 0.259 + n.y * 0.966, n.z);
          vec2 uv = vec2(0.5 + atan(q.x, q.z) / 6.28318, 0.5 + asin(clamp(q.y, -1.0, 1.0)) / 3.14159);
          float m = smoothstep(0.08, 0.7, textureLod(uMap, uv, 0.0).r);
          vec3 c = mix(vec3(0.24, 0.17, 0.21), vec3(1.0, 0.86, 0.68), m);
          float sun = smoothstep(-0.45, 0.55, dot(n, normalize(vec3(-0.4, 0.35, 0.75))));
          c *= (0.3 + 0.9 * sun) * (0.7 + 0.3 * n.z);
          c += vec3(1.0, 0.7, 0.55) * pow(1.0 - n.z, 3.0) * 0.18;
          gl_FragColor = vec4(c * 2.1, a);
          ${OUTPUT}
        }`,
    })
  }, [map])
  const near = useMemo(() => glowMaterial('#ffc896', { power: 2.8, strength: 0.8 }), [])
  const far = useMemo(() => glowMaterial('#8a62c8', { power: 2, strength: 0.55 }), [])

  useFrame(() => {
    const wide = wideness(size.width / size.height)
    const shown = smooth(7.25, 7.9, journey.cam)
    // It climbs a little as we arrive, and hangs in the middle of the last scene.
    const last = smooth(9.1, 10, journey.cam)
    const x = mix(mix(9, 104, wide), mix(0, 114, wide), last)
    group.current.position.set(x, mix(MOON.y - (1 - shown) * 34, mix(22, 62, wide), last), MOON.z)
    group.current.scale.setScalar(MOON.radius * mix(mix(0.74, 0.6, last), 1, wide))
    near.uniforms.uAlpha.value = shown * 0.8
    far.uniforms.uAlpha.value = shown * 0.62
  })

  return (
    <group ref={group}>
      <mesh material={far} scale={11} position={[0, 0, -1.6]} renderOrder={-60}>
        <planeGeometry />
      </mesh>
      <mesh material={near} scale={4.4} position={[0, 0, -1.4]} renderOrder={-59}>
        <planeGeometry />
      </mesh>
      <mesh material={mat} renderOrder={-58}>
        <planeGeometry />
      </mesh>
    </group>
  )
}

/** Paper lanterns, drifting up forever. */
function Lanterns() {
  const { geo, mat } = useMemo(() => {
    const n = quality.lanterns
    const rnd = random(61)
    const profile = [[0.3, -0.62], [0.36, -0.6], [0.43, -0.3], [0.5, 0.1], [0.47, 0.42], [0.32, 0.6], [0.0, 0.66]].map(([x, y]) => new THREE.Vector2(x, y))
    const base = new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(18), 18)
    const geo = new THREE.InstancedBufferGeometry().copy(base)
    geo.instanceCount = n
    const spot = new Float32Array(n * 4)
    const own = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const depth = rnd() ** 0.8
      const z = -13 - depth * 72
      spot.set([(rnd() - 0.5) * (18 + depth * 86), rnd() * 62, z, rnd() * 6.283], i * 4)
      own.set([0.75 + rnd() * 0.6, 0.35 + rnd() * 0.45, rnd(), rnd()], i * 4)
    }
    geo.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 4))
    geo.setAttribute('aOwn', new THREE.InstancedBufferAttribute(own, 4))
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: { uTime: globals.uTime, uAlpha: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aSpot, aOwn;
        uniform float uTime;
        varying float vY, vFace, vFade, vFlick;
        varying float vRib;
        void main() {
          vec3 p = position * aOwn.x;
          float sway = sin(uTime * 0.5 + aSpot.w) * 0.12;
          p.xy = mat2(cos(sway), sin(sway), -sin(sway), cos(sway)) * p.xy;
          float high = 62.0;
          float y = mod(aSpot.y + uTime * aOwn.y, high);
          vec3 at = vec3(aSpot.x + sin(uTime * 0.16 + aSpot.w) * 2.0, y - 2.0, aSpot.z + cos(uTime * 0.13 + aSpot.w) * 1.5);
          vec4 mv = modelViewMatrix * vec4(at + p, 1.0);
          gl_Position = projectionMatrix * mv;
          vY = position.y;
          vec3 n = normalize(normalMatrix * normal);
          vFace = abs(dot(n, normalize(-mv.xyz)));
          vFade = smoothstep(0.0, 6.0, y) * smoothstep(high, high - 14.0, y) * smoothstep(8.0, 14.0, -mv.z);
          vFlick = 0.88 + 0.12 * sin(uTime * (3.0 + aOwn.z * 3.0) + aSpot.w * 9.0) * sin(uTime * 1.7 + aSpot.w);
          vRib = uv.x;
        }`,
      fragmentShader: /* glsl */ `
        varying float vY, vFace, vFade, vFlick, vRib;
        uniform float uAlpha;
        void main() {
          float flame = exp(-pow((vY + 0.42) * 1.9, 2.0));
          vec3 paper = mix(vec3(0.62, 0.11, 0.08), vec3(1.0, 0.42, 0.11), flame);
          float rib = 1.0 - 0.16 * smoothstep(0.86, 1.0, abs(sin(vRib * 3.14159 * 8.0)));
          vec3 c = paper * (0.42 + flame * 1.05) * vFlick * rib;
          c += vec3(1.0, 0.62, 0.24) * pow(flame, 4.0) * vFace * vFace * 0.75;
          c *= 0.72 + 0.28 * vFace;
          gl_FragColor = vec4(c, vFade * uAlpha * 0.96);
          ${OUTPUT}
        }`,
    })
    return { geo, mat }
  }, [])
  useFrame(() => {
    mat.uniforms.uAlpha.value = smooth(7.35, 7.95, journey.cam)
  })
  return <mesh geometry={geo} material={mat} position={[0, 0, SKY_Z + 30]} frustumCulled={false} renderOrder={3} />
}

/** Mist gathers at the foot of each hill. */
const hill = (color, height) =>
  new THREE.ShaderMaterial({
    uniforms: { uColor: { value: col(color) }, uMist: { value: col('#4d3068') }, uHeight: { value: height } },
    vertexShader: /* glsl */ `
      varying float vY;
      void main() {
        vY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vY;
      uniform vec3 uColor, uMist;
      uniform float uHeight;
      void main() {
        gl_FragColor = vec4(mix(uMist, uColor, smoothstep(-0.5, uHeight, vY)), 1.0);
        ${OUTPUT}
      }`,
  })

/** Three quiet ridgelines, so the sky has somewhere to begin. */
function Hills() {
  const layers = useMemo(() => {
    const rnd = random(71)
    return [
      { z: -168, h: 15, base: 2, color: '#3a2352' },
      { z: -128, h: 11, base: 2, color: '#25143b' },
      { z: -92, h: 8, base: 1.5, color: '#1c0e30' },
    ].map(({ z, h, base, color }) => {
      const shape = new THREE.Shape()
      const a = rnd() * 9
      const b = rnd() * 9
      shape.moveTo(-260, -40)
      for (let x = -260; x <= 260; x += 4) {
        const k = x / 60
        shape.lineTo(x, base + h * (0.5 + 0.32 * Math.sin(k + a) + 0.2 * Math.sin(k * 2.3 + b) + 0.05 * Math.sin(k * 7.1 + a)))
      }
      shape.lineTo(260, -40)
      return { z, geo: new THREE.ShapeGeometry(shape), mat: hill(color, base + h * 0.75) }
    })
  }, [])
  return layers.map(({ z, geo, mat }) => <mesh key={z} geometry={geo} material={mat} position={[0, 0, SKY_Z + 30 + z]} />)
}

export default function SkyScene() {
  const root = useRef()
  useFrame(() => {
    root.current.visible = journey.cam > 7.2 || journey.warmup === true
  })
  return (
    <group ref={root}>
      <Moon />
      <Hills />
      <Lanterns />
    </group>
  )
}
