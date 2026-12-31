import * as THREE from 'three'

/** Uniforms every material shares by reference; CameraRig refreshes them. */
export const globals = {
  uTime: { value: 0 },
  uPx: { value: 800 }, // world size to pixels at distance 1
  uCam: { value: new THREE.Vector3() },
  uLite: { value: 0 }, // 1 when bloom is off and glows add up more brightly
}
if (import.meta.env.DEV) window.__globals = globals

/** Written at the end of each fragment shader so both render paths match. */
export const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`

export const additive = (options) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    ...options,
    uniforms: { ...globals, ...options.uniforms },
  })

/** Like `additive`, but it also dims what is behind, so gold stays gold on a blue sky. */
export const ember = (options) =>
  additive({ ...options, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation })
export const EMBER_OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
  gl_FragColor.a *= 0.8;
`

export const col = (hex) => new THREE.Color(hex)

export const PALETTE = {
  white: col('#fff1e6'),
  gold: col('#f5cf8e'),
  blush: col('#f7a8c4'),
  lavender: col('#b9a2ff'),
  cherry: col('#8c1f48'),
}
export const STAR_COLORS = [PALETTE.white, PALETTE.white, PALETTE.gold, PALETTE.blush, PALETTE.lavender]

export function geometry(attributes) {
  const g = new THREE.BufferGeometry()
  for (const [name, [array, size]] of Object.entries(attributes)) g.setAttribute(name, new THREE.BufferAttribute(array, size))
  return g
}

/** Repeatable randomness, so the world looks the same on every visit. */
export function random(seed) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Tileable cloud noise, baked once so the sky costs a few texture reads. */
export function cloudTexture(size = 256) {
  const rnd = random(11)
  const out = new Float32Array(size * size)
  let amp = 0.5
  let total = 0
  for (let cells = 4; cells <= 64; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, rnd)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells
        const gy = (y / size) * cells
        const x0 = Math.floor(gx)
        const y0 = Math.floor(gy)
        let fx = gx - x0
        let fy = gy - y0
        fx = fx * fx * (3 - 2 * fx)
        fy = fy * fy * (3 - 2 * fy)
        const at = (i, j) => grid[((j + cells) % cells) * cells + ((i + cells) % cells)]
        const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
        const low = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx
        out[y * size + x] += (top * (1 - fy) + low * fy) * amp
      }
    }
    total += amp
    amp *= 0.52
  }
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < out.length; i++) data.fill(Math.round((out[i] / total) * 255), i * 4, i * 4 + 4)
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

/* ── the heart ─────────────────────────────────────────────
   (x² + 9/4·z² + y² − 1)³ = x²y³ + 9/80·z²y³
   Along any ray from the centre this has exactly one root, so the surface can
   be found by bisection and given perfectly smooth analytic normals.       */
export function heartPoint(dx, dy, dz, out = new THREE.Vector3()) {
  const a = dx * dx + 2.25 * dz * dz + dy * dy
  const b = Math.cbrt((dx * dx + 0.1125 * dz * dz) * dy ** 3)
  let lo = 0
  let hi = 2
  for (let i = 0; i < 26; i++) {
    const r = (lo + hi) / 2
    if (a * r * r - b * Math.cbrt(r) ** 5 - 1 > 0) hi = r
    else lo = r
  }
  return out.set(dx, dy, dz).multiplyScalar(lo)
}

export function heartGeometry(segments = 128) {
  const g = new THREE.SphereGeometry(1, segments, Math.round(segments * 0.75))
  const p = g.attributes.position
  const n = g.attributes.normal
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i)).normalize()
    heartPoint(v.x, v.y, v.z, v)
    const { x, y, z } = v
    p.setXYZ(i, x, y, z)
    // The same surface written as |p|² − 1 = y·∛(x² + 0.1125·z²), whose slope
    // never vanishes along the waist the way the original's does.
    const k = Math.max(1e-7, x * x + 0.1125 * z * z)
    const root = Math.cbrt(k)
    const pull = (2 * y) / (3 * root * root)
    const nx = 2 * x - pull * x
    const ny = 2 * y - root
    const nz = 4.5 * z - pull * 0.1125 * z
    const l = Math.hypot(nx, ny, nz)
    if (l > 1e-6) n.setXYZ(i, nx / l, ny / l, nz / l)
    else n.setXYZ(i, 0, y > 0 ? 1 : -1, 0)
  }
  return g
}

/** Soft round glow that always faces the camera. */
export function glowMaterial(color, { power = 2.2, strength = 1 } = {}) {
  return additive({
    uniforms: { uColor: { value: col(color) }, uAlpha: { value: 1 }, uPower: { value: power }, uStrength: { value: strength } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv - 0.5;
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(modelMatrix[0].xyz);
        mv.xy += position.xy * s;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uAlpha, uPower, uStrength, uLite;
      void main() {
        float d = max(0.0, 1.0 - length(vUv) * 2.0);
        float a = pow(d, uPower);
        gl_FragColor = vec4(uColor * uStrength * (1.0 + a), a * uAlpha * (1.0 - 0.45 * uLite));
        ${OUTPUT}
      }`,
  })
}
