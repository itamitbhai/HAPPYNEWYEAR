import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { getUi, journey, setUi } from '../lib/journey'
import { LETTER_Z, mix, smooth, wideness } from './layout'
import { additive, geometry, globals, glowMaterial, OUTPUT, random } from './shared'

const W = 4.4
const H = 2.95

function paperTexture(base, fibre) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  const rnd = random(9)
  c.fillStyle = base
  c.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 2600; i++) {
    c.strokeStyle = rnd() > 0.5 ? fibre : 'rgba(255,255,255,.16)'
    c.lineWidth = 0.6 + rnd()
    const x = rnd() * 512
    const y = rnd() * 512
    const a = rnd() * 6.28
    const l = 4 + rnd() * 16
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l)
    c.stroke()
  }
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(0.3, 0.3)
  return t
}

/** The lining: a night sky only seen once the envelope is open. */
function liningTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const c = canvas.getContext('2d')
  const rnd = random(19)
  const g = c.createLinearGradient(0, 0, 1024, 512)
  g.addColorStop(0, '#2b1244')
  g.addColorStop(0.5, '#4a1c4e')
  g.addColorStop(1, '#241038')
  c.fillStyle = g
  c.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(250,216,160,${0.25 + rnd() * 0.75})`
    c.beginPath()
    c.arc(rnd() * 1024, rnd() * 512, 0.8 + rnd() ** 4 * 4, 0, 7)
    c.fill()
  }
  c.strokeStyle = 'rgba(250,216,160,.5)'
  c.lineWidth = 1.6
  for (let k = 0; k < 7; k++) {
    let x = 80 + rnd() * 860
    let y = 60 + rnd() * 380
    c.beginPath()
    c.moveTo(x, y)
    for (let j = 0; j < 4; j++) {
      x += (rnd() - 0.5) * 170
      y += (rnd() - 0.5) * 130
      c.lineTo(x, y)
    }
    c.stroke()
  }
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** The letter itself, seen only as faint handwriting before it reaches us. */
function sheetTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const c = canvas.getContext('2d')
  const g = c.createLinearGradient(0, 0, 768, 512)
  g.addColorStop(0, '#fff8ee')
  g.addColorStop(1, '#f6e6d6')
  c.fillStyle = g
  c.fillRect(0, 0, 768, 512)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const panel = (points) => {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  return new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.014, bevelSegments: 2, curveSegments: 12 })
}

function buildEnvelope() {
  const w = W / 2
  const h = H / 2
  const back = panel([[-w, -h], [w, -h], [w, h], [-w, h]])
  const left = panel([[-w, -h], [0.12, -0.12], [-w, h]])
  const right = panel([[w, h], [-0.12, -0.12], [w, -h]])
  const bottom = panel([[-w, -h], [w, -h], [0.2, 0.02], [0, 0.1], [-0.2, 0.02]])

  const tip = new THREE.Shape()
  tip.moveTo(-w, 0)
  tip.lineTo(-0.3, -1.56)
  tip.quadraticCurveTo(0, -1.78, 0.3, -1.56)
  tip.lineTo(w, 0)
  tip.closePath()
  const flap = new THREE.ExtrudeGeometry(tip, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 12 })
  const lining = new THREE.ShapeGeometry(tip, 12)
  const uv = lining.attributes.uv
  const p = lining.attributes.position
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, -p.getY(i) / 2.2)

  // hand-poured wax: a circle that isn't quite one
  const wax = new THREE.Shape()
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2
    const r = 0.36 + 0.022 * Math.sin(a * 3 + 0.6) + 0.016 * Math.sin(a * 7 + 2) + 0.01 * Math.sin(a * 11)
    i ? wax.lineTo(Math.cos(a) * r, Math.sin(a) * r) : wax.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const seal = new THREE.ExtrudeGeometry(wax, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.05, bevelSegments: 6 })
  const ring = new THREE.TorusGeometry(0.29, 0.02, 10, 60)
  const love = new THREE.Shape()
  love.moveTo(0, -0.17)
  love.bezierCurveTo(-0.32, 0.03, -0.17, 0.25, 0, 0.1)
  love.bezierCurveTo(0.17, 0.25, 0.32, 0.03, 0, -0.17)
  const heart = new THREE.ExtrudeGeometry(love, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.022, bevelSegments: 5, curveSegments: 20 })
  return { back, left, right, bottom, flap, lining, seal, ring, heart }
}

/** Warm motes that spill out when the envelope opens. */
function Motes() {
  const { geo, mat } = useMemo(() => {
    const n = 150
    const rnd = random(41)
    return {
      geo: geometry({ position: [new Float32Array(n * 3), 3], aSeed: [Float32Array.from({ length: n * 4 }, rnd), 4] }),
      mat: additive({
        uniforms: { uOpen: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;
          uniform float uTime, uPx, uOpen;
          varying float vA;
          void main() {
            float life = fract(uTime * (0.09 + aSeed.y * 0.1) + aSeed.x);
            vec3 p = vec3((aSeed.z - 0.5) * 3.6, 0.6 + life * (2.0 + aSeed.w * 2.6), 0.15 + aSeed.w * 0.9 * life);
            p.x += sin(uTime * 0.7 + aSeed.w * 20.0) * 0.3 * life + (aSeed.z - 0.5) * life * 2.5;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((0.03 + aSeed.y * 0.05) * uPx / max(0.4, -mv.z), 1.0, 60.0);
            vA = uOpen * sin(life * 3.14159) * (0.4 + 0.6 * aSeed.w);
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.74, 0.46) * 1.9, exp(-d * d * 4.5) * smoothstep(1.0, 0.7, d) * vA);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uOpen.value = smooth(0.1, 0.5, journey.open)
  })
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={8} />
}

export default function LetterScene() {
  const root = useRef()
  const body = useRef()
  const flap = useRef()
  const sheet = useRef()
  const key = useRef()
  const rim = useRef()
  const inner = useRef()
  const { size } = useThree()

  const parts = useMemo(buildEnvelope, [])
  const mats = useMemo(() => {
    const paper = paperTexture('#fbf0e6', 'rgba(150,96,90,.12)')
    const make = (color, extra) => new THREE.MeshStandardMaterial({ color, map: paper, bumpMap: paper, bumpScale: 0.6, roughness: 0.86, envMapIntensity: 0.22, ...extra })
    return {
      back: make('#cfa9a4'),
      side: make('#e9cfc8'),
      bottom: make('#f6e2da'),
      flap: make('#fff1e8'),
      lining: new THREE.MeshStandardMaterial({ map: liningTexture(), roughness: 0.6, metalness: 0.1, side: THREE.BackSide, envMapIntensity: 0.3 }),
      inside: new THREE.MeshStandardMaterial({ map: liningTexture(), roughness: 0.6, metalness: 0.1, envMapIntensity: 0.3 }),
      sheet: new THREE.MeshStandardMaterial({ map: sheetTexture(), roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.3, transparent: true }),
      shade: [0.3, 0.17].map((opacity) => new THREE.MeshBasicMaterial({ color: '#3d0f24', transparent: true, opacity, depthWrite: false })),
      wax: new THREE.MeshPhysicalMaterial({ color: '#8d1238', roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 0.9, emissive: '#ff3d6e', emissiveIntensity: 0 }),
    }
  }, [])
  const halo = useMemo(() => glowMaterial('#a8375f', { power: 1.9, strength: 0.7 }), [])
  const mouth = useMemo(() => glowMaterial('#ffb676', { power: 2, strength: 1.2 }), [])
  const sealGlow = useMemo(() => glowMaterial('#ff7d9f', { power: 2.6, strength: 1.4 }), [])

  useFrame((_, delta) => {
    const cam = journey.cam
    const near = cam > 5.1 && cam < 7.75
    root.current.visible = near || journey.warmup === true

    // Light finds the envelope as the little heart lands on it.
    const landed = smooth(5.62, 6.02, cam)
    const o = journey.open
    const t = globals.uTime.value
    key.current.intensity = landed * mix(40, 48, o)
    rim.current.intensity = landed * 15
    inner.current.intensity = smooth(0.1, 0.45, o) * 9
    if (!near) return

    const wide = wideness(size.width / size.height)
    const dt = Math.min(delta, 0.05)
    const leave = smooth(7, 7.6, cam)
    const calm = 1 - smooth(0, 0.3, o)
    const b = body.current
    b.position.y = Math.sin(t * 0.7) * 0.07 * calm - smooth(0.55, 1, o) * 1.6 - leave * 2
    b.rotation.x = THREE.MathUtils.damp(b.rotation.x, (-0.06 - journey.pointer.y * 0.12) * calm, 3, dt)
    b.rotation.y = THREE.MathUtils.damp(b.rotation.y, (Math.sin(t * 0.4) * 0.16 + journey.pointer.x * 0.24) * calm, 3, dt)
    b.rotation.z = Math.sin(t * 0.5) * 0.025 * calm + leave * 0.4
    b.scale.setScalar(mix(0.86, 1, wide))

    // flap: lifts towards us, passes upright, settles behind
    const lift = smooth(0.06, 0.42, o)
    flap.current.rotation.x = -lift * Math.PI * 0.985
    flap.current.position.z = mix(0.096, -0.02, smooth(0.45, 0.6, lift))

    // sheet: slides up out of the pocket, then drifts to the reader
    const rise = smooth(0.36, 0.72, o)
    const come = smooth(0.66, 1, o)
    sheet.current.position.set(0, -0.02 + rise * 2.35 + come * 0.5, 0.034 + come * 1.5)
    sheet.current.rotation.set(-0.12 * Math.sin(rise * Math.PI) - come * 0.04, 0, Math.sin(rise * Math.PI) * 0.02)
    sheet.current.scale.setScalar(1 + come * 0.1)
    mats.sheet.opacity = 1 - smooth(0.975, 1, o)

    const flash = Math.exp(-(((cam - 6) / 0.07) ** 2))
    const breathe = 0.5 + 0.5 * Math.sin(t * 1.7)
    mats.wax.emissiveIntensity = flash * 0.8
    mats.shade[0].opacity = 0.2 * (1 - smooth(0, 0.3, lift))
    mats.shade[1].opacity = 0.12 * (1 - smooth(0, 0.3, lift))
    sealGlow.uniforms.uAlpha.value = (flash * 0.9 + (0.03 + breathe * 0.06) * landed) * calm * (1 - leave)
    halo.uniforms.uAlpha.value = landed * 0.42 * (1 - leave)
    mouth.uniforms.uAlpha.value = smooth(0.1, 0.4, o) * (1 - smooth(0.85, 1, o) * 0.6) * 0.42
  })

  const pointer = (on) => () => {
    if (on && (journey.cam < 5.8 || journey.cam > 7.2 || getUi().letter === 'reading')) return
    document.body.classList.toggle('is-pointing', on)
  }
  const click = (e) => {
    if (e.nativeEvent?.target?.closest?.('button, [role="dialog"]')) return
    const { letter } = getUi()
    if (journey.cam > 5.8 && journey.cam < 7.2 && (letter === 'sealed' || letter === 'read')) {
      document.body.classList.remove('is-pointing')
      setUi({ letter: 'opening' })
    }
  }

  return (
    <>
      {/* Lights stay in the scene for good: adding them later would recompile shaders mid-scroll. */}
      <pointLight ref={key} position={[-2.6, 3.2, LETTER_Z + 5]} color="#ffe6d2" intensity={0} distance={22} />
      <pointLight ref={rim} position={[4.2, -1.2, LETTER_Z + 2.4]} color="#d58cff" intensity={0} distance={18} />
      <pointLight ref={inner} position={[0, 1.4, LETTER_Z + 1.4]} color="#ffa55e" intensity={0} distance={12} />
      <group ref={root} position={[0, 0, LETTER_Z]} visible={false}>
        <mesh material={halo} position={[0, 0, -2]} scale={12} renderOrder={-5}>
          <planeGeometry />
        </mesh>
        <group ref={body} onClick={click} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
          <mesh geometry={parts.back} material={mats.back} position={[0, 0, -0.03]} />
          <mesh material={mats.inside} position={[0, 0, -0.008]}>
            <planeGeometry args={[W * 0.985, H * 0.985]} />
          </mesh>
          <mesh ref={sheet} material={mats.sheet}>
            <planeGeometry args={[W * 0.9, H * 0.9]} />
          </mesh>
          <mesh geometry={parts.left} material={mats.side} position={[0, 0, 0.052]} />
          <mesh geometry={parts.right} material={mats.side} position={[0, 0, 0.052]} />
          <mesh geometry={parts.bottom} material={mats.bottom} position={[0, 0, 0.068]} />
          {mats.shade.map((mat, i) => (
            <mesh key={i} geometry={parts.lining} material={mat} position={[0, H / 2 + 0.03, 0.088 + i * 0.001]} scale={[1, 1.035 + i * 0.04, 1]} renderOrder={1} />
          ))}
          <group ref={flap} position={[0, H / 2, 0.085]}>
            <mesh geometry={parts.flap} material={mats.flap} position={[0, 0, 0.012]} />
            <mesh geometry={parts.lining} material={mats.lining} position={[0, 0, -0.004]} />
            <group position={[0, -1.5, 0.05]} rotation={[0, 0, 0.09]}>
              <mesh geometry={parts.seal} material={mats.wax} />
              <mesh geometry={parts.ring} material={mats.wax} position={[0, 0, 0.076]} />
              <mesh geometry={parts.heart} material={mats.wax} position={[0, -0.01, 0.07]} />
              <mesh material={sealGlow} position={[0, 0, 0.16]} scale={2.2} renderOrder={7}>
                <planeGeometry />
              </mesh>
            </group>
          </group>
          <mesh material={mouth} position={[0, 0.9, 0.3]} scale={6} renderOrder={7}>
            <planeGeometry />
          </mesh>
          <Motes />
        </group>
      </group>
    </>
  )
}
