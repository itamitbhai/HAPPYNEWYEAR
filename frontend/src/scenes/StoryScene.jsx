import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hero, story } from '../data/content'
import { quality } from '../lib/device'
import { journey } from '../lib/journey'
import { LETTER_Z, mix, smooth, STORY_Z, wideness } from './layout'
import { additive, geometry, heartPoint, OUTPUT, PALETTE, random } from './shared'

/**
 * One body of stardust that keeps becoming what the words are about:
 * dust, the year, 365 days, an unknown sea, infinity, a smile, photographs,
 * and a heart. The heart then flies ahead and lands as the seal on the letter.
 */
function numerals(text) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 240
  const c = canvas.getContext('2d', { willReadFrequently: true })
  c.font = '500 230px "Bodoni Moda Variable", serif'
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.fillText(text, 320, 196)
  const { data } = c.getImageData(0, 0, 640, 240)
  const hits = []
  for (let y = 0; y < 240; y += 2) for (let x = 0; x < 640; x += 2) if (data[(y * 640 + x) * 4 + 3] > 120) hits.push([(x - 320) / 66, (120 - y) / 66])
  return hits.length ? hits : [[0, 0]]
}

function buildShapes(n) {
  const rnd = random(77)
  const jitter = (s) => (rnd() + rnd() - 1) * s
  const shapes = Array.from({ length: 8 }, () => new Float32Array(n * 3))
  const v = new THREE.Vector3()
  const glyphs = numerals(String(hero.year))
  const rays = Array.from({ length: 365 }, () => 0.25 + rnd() ** 2 * 1.15)
  const frames = [[-3.7, 0.35, 0.16], [-1.9, -0.55, -0.1], [0, 0.3, 0.05], [1.95, -0.5, 0.13], [3.75, 0.4, -0.14]]

  for (let i = 0; i < n; i++) {
    const o = i * 3
    // 0. loose dust
    shapes[0].set([jitter(15), jitter(8), jitter(12)], o)
    // 1. the year
    const g = glyphs[Math.floor(rnd() * glyphs.length)]
    shapes[1].set([g[0] + jitter(0.03), g[1] + jitter(0.03), jitter(0.3)], o)
    // 2. a wheel of 365 days, one ray each
    const day = i % 365
    const a = (day / 365) * Math.PI * 2
    const r = 1.55 + rnd() * rays[day]
    shapes[2].set([Math.cos(a) * r, Math.sin(a) * r, jitter(0.12)], o)
    // 3. a sea nobody has mapped (the shader adds the waves)
    shapes[3].set([jitter(9), -0.4, -5 + rnd() * 8], o)
    // 4. infinity, stored as [phase, offset, offset] so it can flow
    const thick = 0.1 + rnd() ** 3 * 0.35
    const turn = rnd() * 6.283
    shapes[4].set([rnd() * 6.283, Math.cos(turn) * thick, Math.sin(turn) * thick], o)
    // 5. a smile under two small stars
    if (i % 7 < 5) {
      const s = rnd() * 2 - 1
      const q = -Math.PI / 2 + s * 1.12
      const w = 0.17 * (1 - s * s) + 0.03
      const rr = 2.35 + jitter(w * 1.6)
      shapes[5].set([Math.cos(q) * rr * 1.12, Math.sin(q) * rr + 0.75, jitter(0.2)], o)
    } else {
      const side = i % 2 ? 1 : -1
      const q = rnd() * 6.283
      const point = 0.09 + 0.42 * Math.abs(Math.cos(2 * q)) ** 5
      const rr = Math.sqrt(rnd()) * point
      shapes[5].set([side * 1.15 + Math.cos(q) * rr, 1.05 + Math.sin(q) * rr * 1.25, jitter(0.1)], o)
    }
    // 6. five photographs
    const [fx, fy, tilt] = frames[i % 5]
    const inner = i % 3 === 0
    const w = inner ? 0.58 : 0.74
    const top = inner ? 0.78 : 0.94
    const bottom = inner ? -0.4 : -0.94
    let q = rnd() * (4 * w + 2 * (top - bottom))
    let x, y
    if (q < 2 * w) [x, y] = [q - w, top]
    else if ((q -= 2 * w) < 2 * w) [x, y] = [q - w, bottom]
    else if ((q -= 2 * w) < top - bottom) [x, y] = [-w, bottom + q]
    else [x, y] = [w, bottom + q - (top - bottom)]
    x += jitter(0.025)
    y += jitter(0.025)
    shapes[6].set([fx + x * Math.cos(tilt) - y * Math.sin(tilt), fy + x * Math.sin(tilt) + y * Math.cos(tilt), jitter(0.06) + (i % 5) * 0.12 - 0.24], o)
    // 7. a heart
    v.set(jitter(1), jitter(1), jitter(0.75)).normalize()
    heartPoint(v.x, v.y, v.z, v).multiplyScalar(2.05 * (i % 4 ? 1 : Math.cbrt(rnd())))
    v.toArray(shapes[7], o)
  }
  return shapes
}

export default function StoryScene() {
  const points = useRef()
  const { size } = useThree()
  const { geo, mat } = useMemo(() => {
    const n = quality.story
    const rnd = random(5)
    const color = new Float32Array(n * 3)
    const palette = [PALETTE.gold, PALETTE.white, PALETTE.blush, PALETTE.lavender, PALETTE.gold]
    for (let i = 0; i < n; i++) palette[Math.floor(rnd() * 5)].toArray(color, i * 3)
    const shapes = buildShapes(n)
    const attributes = { position: [shapes[0], 3], aColor: [color, 3], aSeed: [Float32Array.from({ length: n * 2 }, rnd), 2] }
    for (let i = 1; i < 8; i++) attributes[`s${i}`] = [shapes[i], 3]
    return {
      geo: geometry(attributes),
      mat: additive({
        uniforms: {
          uStage: { value: 0 },
          uAlpha: { value: 0 },
          uScale: { value: 1 },
          uCollapse: { value: 0 },
        },
        vertexShader: /* glsl */ `
          attribute vec3 aColor, s1, s2, s3, s4, s5, s6, s7;
          attribute vec2 aSeed;
          uniform float uTime, uPx, uStage, uAlpha, uScale, uCollapse;
          varying vec3 vColor;
          varying float vA;

          vec3 shape(int k) {
            if (k == 0) return position + vec3(sin(uTime * 0.2 + aSeed.x * 20.0), cos(uTime * 0.17 + aSeed.y * 20.0), 0.0) * 0.5;
            if (k == 1) return s1;
            if (k == 2) { float a = uTime * 0.06; return vec3(s2.x * cos(a) - s2.y * sin(a), s2.x * sin(a) + s2.y * cos(a), s2.z); }
            if (k == 3) return s3 + vec3(0.0, sin(s3.x * 0.75 + uTime * 0.7) * 0.5 + sin(s3.z * 1.2 - uTime * 0.9 + s3.x * 0.3) * 0.35, 0.0);
            if (k == 4) {
              float t = s4.x + uTime * 0.35;
              float d = 1.0 + sin(t) * sin(t);
              return vec3(3.7 * cos(t) / d + s4.y, 3.9 * sin(t) * cos(t) / d + s4.z, sin(t) * 0.8);
            }
            if (k == 5) return s5;
            if (k == 6) return s6 + vec3(0.0, sin(uTime * 0.6 + floor(s6.z * 8.0) * 1.7) * 0.07, 0.0);
            float r = sin(uTime * 0.45) * 0.55;
            return vec3(s7.x * cos(r) + s7.z * sin(r), s7.y, s7.z * cos(r) - s7.x * sin(r)) * (1.0 + 0.03 * sin(uTime * 2.6));
          }

          void main() {
            int from = int(floor(uStage));
            float m = fract(uStage);
            // each grain leaves in its own time and curls on the way
            float own = smoothstep(aSeed.x * 0.42, aSeed.x * 0.42 + 0.58, m);
            vec3 a = shape(from);
            vec3 b = m > 0.0 ? shape(min(from + 1, 7)) : a;
            vec3 p = mix(a, b, own);
            float loose = sin(own * 3.14159);
            float w = aSeed.y * 6.283 + uTime * 0.4;
            p += loose * vec3(cos(w), sin(w * 1.3), sin(w)) * (0.5 + aSeed.x * 1.5);
            p += 0.022 * vec3(sin(uTime * 1.3 + aSeed.x * 60.0), cos(uTime * 1.1 + aSeed.y * 60.0), 0.0);

            vec4 mv = modelViewMatrix * vec4(p * uScale, 1.0);
            gl_Position = projectionMatrix * mv;
            float big = pow(aSeed.y, 10.0);
            gl_PointSize = clamp((0.035 + big * 0.11) * mix(1.0, 0.45, uCollapse) * uPx / max(0.4, -mv.z), 1.0, 40.0);
            float tw = 0.6 + 0.4 * sin(uTime * (1.0 + aSeed.x * 3.0) + aSeed.y * 50.0);
            vA = uAlpha * tw * (0.5 + 0.5 * big) * mix(1.0, 0.16, uCollapse);
            float heart = clamp(uStage - 6.0, 0.0, 1.0);
            vColor = mix(aColor, vec3(1.0, 0.36, 0.56), heart * 0.55);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vColor * 1.5, exp(-d * d * 4.5) * smoothstep(1.0, 0.7, d) * vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])

  useFrame(() => {
    const cam = journey.cam
    const g = points.current
    g.visible = (cam > 3.2 && cam < 6.05) || journey.warmup === true
    if (!g.visible) return
    const wide = wideness(size.width / size.height)
    const n = story.lines.length
    const s = Math.min(n - 0.001, Math.max(0, cam - 4) * n)
    const line = Math.floor(s)
    // gather during the first half of each line, then hold still to be read
    const stage = ((line + smooth(0, 0.46, s - line)) * 7) / n
    mat.uniforms.uStage.value = Math.min(7, stage)

    const t = Math.max(0, cam - 5)
    const fly = smooth(0, 0.82, t)
    const small = smooth(0, 0.42, t)
    mat.uniforms.uScale.value = mix(mix(0.8, 1.12, wide), 0.07, small)
    mat.uniforms.uCollapse.value = small
    mat.uniforms.uAlpha.value = smooth(3.25, 4, cam) * (1 - smooth(0.86, 0.99, t))
    g.position.set(Math.sin(fly * Math.PI * 2) * 3.4, Math.sin(fly * Math.PI) * 1.6 + mix(0, -0.13, fly), mix(STORY_Z, LETTER_Z + 0.3, fly))
  })

  return <points ref={points} geometry={geo} material={mat} frustumCulled={false} visible={false} renderOrder={4} />
}
