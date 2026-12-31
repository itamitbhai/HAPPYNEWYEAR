import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { col, geometry, globals, OUTPUT, random } from './shared'

/** One painted wing: body edge on the left, wingtip on the right. */
function wingTexture() {
  const S = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const c = canvas.getContext('2d')
  const fore = new Path2D('M6 128 C 40 60, 120 8, 226 10 C 252 14, 246 60, 218 98 C 186 136, 96 144, 6 134 Z')
  const hind = new Path2D('M6 132 C 60 128, 150 128, 186 158 C 212 186, 190 226, 158 232 C 146 236, 150 252, 138 252 C 126 250, 126 236, 112 228 C 62 208, 26 172, 6 138 Z')
  for (const [path, x, y, r] of [
    [hind, 20, 134, 190],
    [fore, 14, 126, 250],
  ]) {
    const g = c.createRadialGradient(x, y, 4, x, y, r)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.4, 'rgba(205,205,205,.9)')
    g.addColorStop(0.78, 'rgba(120,120,120,.85)')
    g.addColorStop(1, 'rgba(60,60,60,.9)')
    c.fillStyle = g
    c.fill(path)
    c.save()
    c.clip(path)
    c.strokeStyle = 'rgba(40,40,40,.5)'
    c.lineWidth = 1.6
    const to = path === fore ? [[228, 12], [240, 44], [226, 84], [190, 116], [140, 136]] : [[186, 160], [196, 196], [168, 230], [128, 238], [84, 214]]
    for (const [tx, ty] of to) {
      c.beginPath()
      c.moveTo(8, 131)
      c.quadraticCurveTo((8 + tx) / 2 + 6, (131 + ty) / 2 + (path === fore ? -14 : -8), tx, ty)
      c.stroke()
    }
    c.restore()
    c.strokeStyle = 'rgba(255,255,255,.95)'
    c.lineWidth = 3.2
    c.stroke(path)
  }
  c.fillStyle = '#fff'
  for (const [x, y, r] of [[218, 30, 4], [224, 52, 3.4], [214, 74, 3], [176, 180, 4], [180, 202, 3.4], [160, 218, 3]]) {
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 4
  return texture
}
let wing

const TINTS = ['#ff9fc6', '#c3a4ff', '#ffd48f', '#ff86b0', '#a98cff', '#ffc3d6']

/**
 * A flock that lives entirely on the GPU. Every butterfly follows its own
 * looping path around `center`, facing where it flies and beating its wings.
 */
export default function Butterflies({ count, center, spread, size = 0.3, seed = 1, getAlpha }) {
  const { geo, mat } = useMemo(() => {
    wing ??= wingTexture()
    const rnd = random(seed * 97)
    // two quads, mirrored around the body
    const base = geometry({
      position: [new Float32Array(24), 3],
      aCorner: [new Float32Array([-1, 0, -1, -1, 1, -1, -1, 1, 1, -1, 0, 1, 1, 0, -1, 1, 1, -1, 1, 1, 1, 1, 0, 1]), 3],
    })
    base.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    const geo = new THREE.InstancedBufferGeometry().copy(base)
    geo.instanceCount = count
    const a = new Float32Array(count * 4)
    const b = new Float32Array(count * 4)
    const tint = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      a.set([rnd() * 6.283, 0.1 + rnd() * 0.13, 0.55 + rnd() * 0.45, rnd() * 6.283], i * 4)
      b.set([0.65 + rnd() * 0.7, 8 + rnd() * 5, rnd() * 2 - 1, rnd() > 0.5 ? 1 : -1], i * 4)
      col(TINTS[i % TINTS.length]).toArray(tint, i * 3)
    }
    geo.setAttribute('aPath', new THREE.InstancedBufferAttribute(a, 4))
    geo.setAttribute('aBody', new THREE.InstancedBufferAttribute(b, 4))
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3))
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: globals.uTime,
        uWing: { value: wing },
        uCenter: { value: new THREE.Vector3(...center) },
        uSpread: { value: new THREE.Vector3(...spread) },
        uSize: { value: size },
        uAlpha: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aCorner;
        attribute vec4 aPath, aBody;
        attribute vec3 aTint;
        uniform float uTime, uSize;
        uniform vec3 uCenter, uSpread;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vLift;
        vec3 path(float t) {
          float a = aPath.x + t * aPath.y * aBody.w;
          float r = aPath.z * (0.85 + 0.15 * sin(t * 0.31 + aPath.w));
          return vec3(
            cos(a) * r + 0.10 * sin(t * 0.83 + aPath.w),
            aBody.z * 0.75 + 0.22 * sin(t * 0.47 + aPath.w) + 0.06 * sin(t * 1.9 + aPath.x),
            sin(a) * r + 0.10 * cos(t * 0.71 + aPath.x)
          ) * uSpread + uCenter;
        }
        void main() {
          vec3 here = path(uTime);
          vec3 dir = normalize(path(uTime + 0.12) - here + vec3(0.0, 0.0001, 0.0));
          vec3 right = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(right, dir);
          // butterflies fly half upright, which also shows us their wings
          vec3 fwd = normalize(dir + up * 0.9);
          up = cross(right, fwd);

          float beat = sin(uTime * aBody.y + aPath.w * 5.0);
          float glide = smoothstep(-0.2, 0.7, sin(uTime * 0.6 + aPath.w));
          float angle = mix(0.35 + 0.85 * (beat * 0.5 + 0.5), 0.5 + 0.12 * beat, glide * 0.7);
          float s = uSize * aBody.x;
          vec3 p = here
            + right * aCorner.x * aCorner.y * cos(angle) * s
            + up * aCorner.y * sin(angle) * s
            + fwd * aCorner.z * 0.92 * s
            + vec3(0.0, beat * 0.06 * s, 0.0);
          vUv = vec2(aCorner.y, aCorner.z * 0.5 + 0.5);
          vTint = aTint;
          vLift = 0.75 + 0.35 * cos(angle);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uWing;
        uniform float uAlpha;
        varying vec2 vUv;
        varying vec3 vTint;
        varying float vLift;
        void main() {
          vec4 w = texture2D(uWing, vUv);
          if (w.a < 0.02) discard;
          vec3 c = vTint * w.r * w.r * 1.7 * vLift + vec3(1.0, 0.9, 0.85) * pow(w.r, 8.0) * 0.9;
          gl_FragColor = vec4(c, w.a * uAlpha * 0.95);
          ${OUTPUT}
        }`,
    })
    return { geo, mat }
  }, [count, seed, size]) // eslint-disable-line

  useFrame(() => {
    mat.uniforms.uAlpha.value = getAlpha ? getAlpha() : 1
  })

  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />
}
