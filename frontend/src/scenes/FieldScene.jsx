import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { quality } from '../lib/device'
import { journey } from '../lib/journey'
import Butterflies from './Butterflies'
import { mix, SKY_Z, smooth, wideness } from './layout'
import { additive, col, geometry, globals, OUTPUT, random } from './shared'

const ORIGIN = SKY_Z + 30 // where the camera comes to rest

/**
 * One flower, described rather than modelled. The vertex shader curls each
 * petal from closed bud to open bloom; the fragment shader cuts its outline,
 * so the edges stay soft and round however close you get.
 */
function flowerGeometry(petals, inner, rows) {
  const corner = [] // part, along, across, petal angle
  const index = []
  const strip = (part, angle, rows, cols) => {
    const start = corner.length / 4
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) corner.push(part, r / rows, (c / cols) * 2 - 1, angle)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = start + r * (cols + 1) + c
        index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1)
      }
  }
  strip(0, 0, 5, 1) // stem
  for (let i = 0; i < petals; i++) strip(1, (i / petals) * Math.PI * 2, rows, 2)
  for (let i = 0; i < inner; i++) strip(2, ((i + 0.5) / inner) * Math.PI * 2, rows, 2) // inner ring
  strip(3, 0, 1, 1) // the glowing eye
  const g = geometry({ position: [new Float32Array((corner.length / 4) * 3), 3], aCorner: [new Float32Array(corner), 4] })
  g.setIndex(index)
  return g
}

const TINTS = [
  ['#ff8fbd', '#fff0d2'],
  ['#b48dff', '#ffd3ea'],
  ['#ffc4da', '#ffb27e'],
  ['#f06aa8', '#ffe0b0'],
  ['#8f78ff', '#f2dcff'],
  ['#ffbf7a', '#fff0d2'],
]

/** Where every flower stands. Shared by the petals and by their halos. */
function plant() {
  const n = quality.flowers
  const rnd = random(83)
  const spot = new Float32Array(n * 4) // x, z, height, turn
  const own = new Float32Array(n * 4) // size, openness, delay, phase
  const tint = new Float32Array(n * 3)
  const base = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    // golden-ratio spacing: scattered, yet never clumped or lined up
    const depth = ((i + 0.5) / n) ** 1.45
    const across = (i * 0.61803398875 + rnd() * 0.05) % 1
    const z = -4.6 - depth * 44
    const x = (across - 0.5) * (9 + depth * 72)
    spot.set([x, z, 0.42 + rnd() * 0.75 + depth * 0.15, rnd() * 6.283], i * 4)
    own.set([0.19 + rnd() * 0.17, rnd(), Math.min(1, Math.hypot(x * 0.7, z + 4) / 44), rnd() * 6.283], i * 4)
    const [tip, root] = TINTS[Math.floor(rnd() * TINTS.length)]
    col(tip).toArray(tint, i * 3)
    col(root).toArray(base, i * 3)
  }
  return { n, spot, own, tint, base }
}

const HEAD = /* glsl */ `
  uniform float uTime, uBloom, uSpan;
  float wakeOf(float delay) { return smoothstep(delay * 0.7, delay * 0.7 + 0.3, uBloom); }
  vec3 bend(vec4 spot, vec4 own, float u) {
    vec2 wind = vec2(
      sin(uTime * 0.9 + spot.x * 0.35 + own.w * 0.4) + 0.5 * sin(uTime * 1.9 + spot.y * 0.5 + own.w),
      cos(uTime * 0.7 + spot.y * 0.3)) * vec2(0.07, 0.04);
    float height = spot.z * (0.55 + 0.45 * wakeOf(own.z));
    vec2 lean = (wind + vec2(sin(spot.w), cos(spot.w)) * 0.12) * u * u;
    return vec3(spot.x * uSpan + lean.x, u * height, spot.y + lean.y);
  }
`

function Flowers() {
  const { size } = useThree()
  const shared = useMemo(() => ({ uTime: globals.uTime, uBloom: { value: 0 }, uSpan: { value: 1 } }), [])
  const field = useMemo(plant, [])

  const { near, far, mat } = useMemo(() => {
    // Flowers are planted front to back: full blooms up close, simpler ones beyond.
    const bed = (shape, from, to) => {
      const geo = new THREE.InstancedBufferGeometry().copy(shape)
      geo.instanceCount = to - from
      const part = (array, size) => new THREE.InstancedBufferAttribute(array.subarray(from * size, to * size), size)
      geo.setAttribute('aSpot', part(field.spot, 4))
      geo.setAttribute('aOwn', part(field.own, 4))
      geo.setAttribute('aTint', part(field.tint, 3))
      geo.setAttribute('aRoot', part(field.base, 3))
      return geo
    }
    const split = Math.round(field.n * 0.26)
    const near = bed(flowerGeometry(7, 6, 5), 0, split)
    const far = bed(flowerGeometry(5, 3, 2), split, field.n)
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      alphaToCoverage: true,
      uniforms: { ...shared, uMist: { value: col('#4a2a5c') } },
      vertexShader: /* glsl */ `
        attribute vec4 aCorner, aSpot, aOwn;
        attribute vec3 aTint, aRoot;
        ${HEAD}
        varying vec3 vTint, vRoot;
        varying vec2 vPetal;
        varying float vDist, vPart, vWake, vLight;
        void main() {
          float part = aCorner.x, u = aCorner.y, v = aCorner.z, angle = aCorner.w + aSpot.w;
          float wake = wakeOf(aOwn.z);
          vec3 p;
          vLight = 1.0;
          if (part < 0.5) {
            p = bend(aSpot, aOwn, u);
            p.x += v * 0.0105;
          } else {
            float s = aOwn.x * (0.42 + 0.58 * wake);
            if (part < 2.5) {
              bool inner = part > 1.5;
              float openness = mix(0.12, (inner ? 0.74 : 1.12) + aOwn.y * 0.26, wake);
              // an arc of a circle, integrated so the petal keeps its length
              float a0 = openness * 0.42;
              float curl = max(0.02, openness * 0.8);
              float phi = a0 + curl * u;
              float len = inner ? 0.66 : 1.0;
              vec3 dir = vec3(cos(angle), 0.0, sin(angle));
              vec3 side = vec3(-dir.z, 0.0, dir.x);
              vec3 lift = vec3(-dir.x * cos(phi), sin(phi), -dir.z * cos(phi));
              float width = (inner ? 0.27 : 0.4) * mix(0.55, 1.0, wake);
              p = dir * (cos(a0) - cos(phi)) / curl * len + vec3(0.0, (sin(phi) - sin(a0)) / curl * len, 0.0);
              p += side * v * width + lift * (v * v * 0.1 + sin(angle * 5.0 + u * 4.0) * 0.025 * u);
              vLight = 0.84 + 0.2 * dot(dir, normalize(vec3(0.6, 0.0, -0.8))) + (inner ? 0.08 : 0.0);
            } else {
              p = vec3(v * 0.17, 0.12, (u - 0.5) * 0.34);
            }
            // tip the face of the flower towards whoever is looking
            vec2 lean = normalize(vec2(sin(aSpot.w * 3.0) * 0.75, 1.0));
            float tilt = (0.62 + aOwn.y * 0.42) * mix(0.35, 1.0, wake);
            float along = dot(p.xz, lean);
            float up = p.y;
            p.xz += lean * (along * cos(tilt) + up * sin(tilt) - along);
            p.y = up * cos(tilt) - along * sin(tilt);
            p = p * s + bend(aSpot, aOwn, 1.0);
          }
          vPetal = vec2(u, v);
          vPart = part;
          vWake = wake;
          vTint = aTint;
          vRoot = aRoot;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTint, vRoot;
        varying vec2 vPetal;
        varying float vDist, vPart, vWake, vLight;
        uniform float uTime;
        uniform vec3 uMist;
        void main() {
          float u = vPetal.x, v = vPetal.y;
          vec3 c;
          float a = 1.0;
          if (vPart < 0.5) {
            c = mix(vec3(0.012, 0.02, 0.03), vec3(0.07, 0.13, 0.11), u) * (0.8 + 0.6 * vWake);
          } else if (vPart < 2.5) {
            // the outline: narrow at the root, full near the end, gently rounded
            float w = pow(max(0.0, sin(3.14159 * pow(u, 1.45))), 0.55) * (1.0 - 0.05 * cos(u * 9.0));
            w = mix(w, 0.32 + u, step(u, 0.12) * 0.6);
            float d = w - abs(v);
            a = clamp(d / max(fwidth(d), 0.001) + 0.5, 0.0, 1.0);
            if (a < 0.05) discard;
            float x = abs(v) / max(w, 0.05);
            c = mix(vRoot * 1.15, vTint, smoothstep(0.02, 0.62, u));
            c *= 1.0 - 0.13 * smoothstep(0.25, 0.95, sin(v * 24.0 + u * 2.0)) * smoothstep(0.05, 0.4, u) * (1.0 - u); // veins
            c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, u) + 0.2 * smoothstep(0.55, 1.0, x); // cupped, with lit edges
            // lit from within: the glow lives near the eye and fades to night at the tips
            c *= vLight * mix(0.2, 0.3 + 0.62 * exp(-u * u * 2.2) + 0.12 * vLight, vWake);
            c = mix(c, c * vec3(0.78, 0.74, 1.05), smoothstep(0.35, 1.0, u) * 0.7);
          } else {
            float r = length(vec2(v, u * 2.0 - 1.0));
            a = clamp((1.0 - r) / max(fwidth(r), 0.001), 0.0, 1.0);
            if (a < 0.05) discard;
            float seeds = 0.8 + 0.2 * sin(atan(v, u - 0.5) * 9.0 + r * 16.0);
            c = mix(vec3(1.0, 0.82, 0.4), vec3(0.95, 0.42, 0.14), r * r) * seeds * mix(0.12, 1.5, vWake) * (0.92 + 0.08 * sin(uTime * 1.3));
          }
          gl_FragColor = vec4(mix(c, uMist, smoothstep(16.0, 56.0, vDist) * 0.6), a);
          ${OUTPUT}
        }`,
    })
    return { near, far, mat }
  }, [field, shared])

  // A breath of light around each bloom, and tiny sparks of colour in the grass.
  const halo = useMemo(() => {
    const extra = Math.round(field.n * 0.9)
    const n = field.n + extra
    const rnd = random(131)
    const spot = new Float32Array(n * 4)
    const own = new Float32Array(n * 4)
    const tint = new Float32Array(n * 3)
    const kind = new Float32Array(n)
    spot.set(field.spot)
    own.set(field.own)
    tint.set(field.tint)
    for (let i = field.n; i < n; i++) {
      const depth = rnd() ** 1.4
      const x = (rnd() - 0.5) * (10 + depth * 74)
      const z = -4.4 - depth * 46
      spot.set([x, z, 0.12 + rnd() * 0.4, rnd() * 6.283], i * 4)
      own.set([0.25 + rnd() * 0.3, rnd(), Math.min(1, Math.hypot(x * 0.7, z + 4) / 44), rnd() * 6.283], i * 4)
      col(TINTS[Math.floor(rnd() * TINTS.length)][0]).toArray(tint, i * 3)
      kind[i] = 1
    }
    return {
      geo: geometry({ position: [new Float32Array(n * 3), 3], aSpot: [spot, 4], aOwn: [own, 4], aTint: [tint, 3], aKind: [kind, 1] }),
      mat: additive({
        uniforms: { ...shared },
        vertexShader: /* glsl */ `
          attribute vec4 aSpot, aOwn;
          attribute vec3 aTint;
          attribute float aKind;
          uniform float uPx;
          ${HEAD}
          varying vec3 vColor;
          varying float vA, vKind;
          void main() {
            float wake = wakeOf(aOwn.z);
            vec3 p = bend(aSpot, aOwn, 1.0) + vec3(0.0, 0.05, 0.1);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float dist = max(0.6, -mv.z);
            float world = aKind > 0.5 ? aOwn.x * 0.16 : aOwn.x * 3.4;
            gl_PointSize = clamp(world * uPx / dist, 1.5, 150.0);
            float breathe = 0.85 + 0.15 * sin(uTime * 1.1 + aOwn.w);
            vA = wake * breathe * (aKind > 0.5 ? 0.85 : 0.2) * smoothstep(60.0, 18.0, dist);
            vColor = aTint;
            vKind = aKind;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA, vKind;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = vKind > 0.5 ? exp(-d * d * 4.0) : pow(max(0.0, 1.0 - d), 2.2);
            gl_FragColor = vec4(vColor * (1.0 + vKind * 0.5), a * vA * smoothstep(1.0, 0.8, d));
            ${OUTPUT}
          }`,
      }),
    }
  }, [field, shared])

  useFrame(() => {
    shared.uBloom.value = journey.flowers
    shared.uSpan.value = mix(0.5, 1, wideness(size.width / size.height))
  })
  return (
    <>
      <mesh geometry={near} material={mat} frustumCulled={false} />
      <mesh geometry={far} material={mat} frustumCulled={false} />
      <points geometry={halo.geo} material={halo.mat} frustumCulled={false} renderOrder={4} />
    </>
  )
}

function Grass() {
  const { geo, mat } = useMemo(() => {
    const n = quality.grass
    const rnd = random(89)
    const base = geometry({ position: [new Float32Array(15), 3], aCorner: [new Float32Array([-1, 0, 1, 0, -0.7, 0.5, 0.7, 0.5, 0, 1]), 2] })
    base.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4])
    const geo = new THREE.InstancedBufferGeometry().copy(base)
    geo.instanceCount = n
    const spot = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const depth = rnd() ** 1.7
      spot.set([(rnd() - 0.5) * (8 + depth * 84), 1.5 - depth * 52, 0.24 + rnd() * 0.42, rnd() * 6.283], i * 4)
    }
    geo.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 4))
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: globals.uTime, uBloom: { value: 0 }, uMist: { value: col('#3d2350') } },
      vertexShader: /* glsl */ `
        attribute vec2 aCorner;
        attribute vec4 aSpot;
        uniform float uTime, uBloom;
        varying float vT, vDist, vGust;
        void main() {
          float t = aCorner.y;
          float gust = sin(aSpot.x * 0.22 + uTime * 0.8) * 0.5 + sin(aSpot.y * 0.35 + uTime * 0.6 + aSpot.x * 0.1) * 0.5;
          float w = 0.013 + 0.0009 * -aSpot.y;
          vec3 p = vec3(cos(aSpot.w) * aCorner.x * w, t * aSpot.z, sin(aSpot.w) * aCorner.x * w);
          p.x += t * t * (0.09 * gust + sin(aSpot.w * 3.0) * 0.12);
          p.z += t * t * cos(aSpot.w * 5.0) * 0.1;
          p.xz += aSpot.xy;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vT = t;
          vGust = gust * 0.5 + 0.5;
          vDist = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vT, vDist, vGust;
        uniform float uBloom;
        uniform vec3 uMist;
        void main() {
          vec3 c = mix(vec3(0.010, 0.008, 0.022), vec3(0.075, 0.085, 0.14), vT * vT);
          c += vec3(0.10, 0.05, 0.10) * vT * vT * (vGust * 0.7 + uBloom * 0.5);
          gl_FragColor = vec4(mix(c, uMist, smoothstep(12.0, 54.0, vDist) * 0.8), 1.0);
          ${OUTPUT}
        }`,
    })
    return { geo, mat }
  }, [])
  useFrame(() => {
    mat.uniforms.uBloom.value = journey.flowers
  })
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

function Fireflies() {
  const { geo, mat } = useMemo(() => {
    const n = quality.fireflies
    const rnd = random(97)
    const position = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) position.set([(rnd() - 0.5) * 34, 0.25 + rnd() ** 1.6 * 4.2, -1.5 - rnd() * 30], i * 3)
    return {
      geo: geometry({ position: [position, 3], aSeed: [Float32Array.from({ length: n }, rnd), 1] }),
      mat: additive({
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime, uPx, uAlpha;
          varying float vA;
          void main() {
            float s = aSeed * 40.0;
            vec3 p = position + vec3(sin(uTime * 0.31 + s), sin(uTime * 0.47 + s * 2.0) * 0.5, cos(uTime * 0.27 + s)) * 0.7;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((0.06 + aSeed * 0.05) * uPx / max(0.5, -mv.z), 1.5, 46.0);
            vA = uAlpha * pow(0.5 + 0.5 * sin(uTime * (0.7 + aSeed) + s), 2.0);
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.8, 0.44) * 1.8, exp(-d * d * 5.0) * smoothstep(1.0, 0.7, d) * vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uAlpha.value = smooth(9.2, 10, journey.cam) * (0.35 + 0.65 * journey.flowers)
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />
}

function Ground() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uNear: { value: col('#0a0616') }, uFar: { value: col('#4d3068') } },
        vertexShader: /* glsl */ `
          varying float vDist;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vDist = length(mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vDist;
          uniform vec3 uNear, uFar;
          void main() {
            gl_FragColor = vec4(mix(uNear, uFar, smoothstep(14.0, 95.0, vDist)), 1.0);
            ${OUTPUT}
          }`,
      }),
    [],
  )
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -60]}>
      <planeGeometry args={[520, 180, 24, 24]} />
    </mesh>
  )
}

export default function FieldScene() {
  const root = useRef()
  useFrame(() => {
    root.current.visible = journey.cam > 7.35 || journey.warmup === true
  })
  return (
    <group ref={root} position={[0, 0, ORIGIN]}>
      <Ground />
      <Grass />
      <Flowers />
      <Fireflies />
      <Butterflies
        count={quality.butterflies}
        center={[0, 1.75, ORIGIN - 9]}
        spread={[5.2, 1.5, 4]}
        size={0.2}
        seed={9}
        getAlpha={() => smooth(9.4, 10, journey.cam) * smooth(0.15, 0.6, journey.flowers)}
      />
    </group>
  )
}
