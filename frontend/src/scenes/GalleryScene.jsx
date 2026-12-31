import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { memories } from '../data/memories'
import { sfx } from '../lib/audio'
import { journey, presence, setUi } from '../lib/journey'
import { CARD, drawPolaroid } from '../lib/photos'
import { mix, photoSpot, photoZ, PHOTOS, smooth, wideness } from './layout'
import { additive, globals, OUTPUT, random } from './shared'

const W = 2.35
const H = (W * CARD.h) / CARD.w

const paper = (map) =>
  new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uMap: { value: map },
      uTime: globals.uTime,
      uLite: globals.uLite,
      uFade: { value: 0 },
      uBlur: { value: 0 },
      uLift: { value: 0 },
      uDim: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN, vV;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        // real prints are never perfectly flat
        p.z += (uv.x - 0.5) * (uv.x - 0.5) * 0.16 + sin(uTime * 0.7 + uv.y * 3.0) * 0.008;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalMatrix * normalize(vec3((0.5 - uv.x) * 0.3, 0.0, 1.0));
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN, vV;
      uniform sampler2D uMap;
      uniform float uFade, uBlur, uLift, uDim, uLite;
      void main() {
        vec3 c = texture2D(uMap, vUv, uBlur).rgb;
        vec2 q = vUv * vec2(${CARD.w.toFixed(1)}, ${CARD.h.toFixed(1)});
        vec2 edge = min(q, vec2(${CARD.w.toFixed(1)}, ${CARD.h.toFixed(1)}) - q);
        float corner = length(max(vec2(16.0) - edge, 0.0));
        float a = 1.0 - smoothstep(14.5, 16.5, corner);
        vec3 n = normalize(vN);
        // light rolling over the print as it turns
        float sheen = pow(max(0.0, dot(reflect(-vV, n), normalize(vec3(-0.45, 0.6, 0.7)))), 14.0);
        float shade = 0.97 + 0.18 * smoothstep(0.2, 1.0, dot(n, vV));
        // hold the whites back so bloom never washes out the handwriting
        c /= 1.0 + mix(0.62, 0.2, uLite) * dot(c, vec3(0.3, 0.55, 0.15));
        c = c * shade * (1.0 + uLift * 0.05) + vec3(1.0, 0.86, 0.8) * sheen * 0.09;
        c = mix(c, c * vec3(0.30, 0.20, 0.36), uDim);
        gl_FragColor = vec4(c, a * uFade);
        ${OUTPUT}
      }`,
  })

const overUi = (e) => e.nativeEvent?.target?.closest?.('button, a, [role="dialog"]')

function Polaroid({ memory, index }) {
  const group = useRef()
  const { camera, gl, size } = useThree()
  const [texture, setTexture] = useState(null)
  const s = useMemo(() => ({ lift: 0, dim: 0 }), [])
  const front = useMemo(() => {
    const blank = new THREE.DataTexture(new Uint8Array([240, 230, 222, 255]), 1, 1)
    blank.needsUpdate = true
    return paper(blank)
  }, [])
  const back = useMemo(() => new THREE.MeshBasicMaterial({ color: '#c9b3b8', transparent: true }), [])

  useEffect(() => {
    let alive = true
    drawPolaroid(memory).then((canvas) => {
      if (!alive) return
      const t = new THREE.CanvasTexture(canvas)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
      front.uniforms.uMap.value = t
      gl.initTexture(t)
      setTexture(t)
    })
    return () => {
      alive = false
    }
  }, [memory, front, gl])
  useEffect(() => () => texture?.dispose(), [texture])

  useFrame((_, delta) => {
    const g = group.current
    const dt = Math.min(delta, 0.05)
    const t = globals.uTime.value
    const wide = wideness(size.width / size.height)
    const spot = photoSpot(index, wide)
    const stop = mix(8.6, 5.4, wide)
    const dist = camera.position.z - spot.z
    const hovered = journey.hover === index && !journey.album
    s.lift = THREE.MathUtils.damp(s.lift, hovered ? 1 : 0, 7, dt)
    s.dim = THREE.MathUtils.damp(s.dim, journey.hover >= 0 && !hovered ? 0.6 : 0, 5, dt)

    // As we glide past, the photo swings politely out of the way.
    const past = 1 - smooth(stop * 0.42, stop * 0.88, dist)
    const fade = (1 - smooth(stop + 13, stop + 27, dist)) * smooth(0.6, 1.8, dist) * smooth(1.35, 1.85, journey.cam)
    g.visible = (fade > 0.004 && dist > 0) || journey.warmup === true
    if (!g.visible) return
    g.position.set(
      spot.x + spot.side * past * mix(3.4, 3.2, wide),
      spot.y + Math.sin(t * 0.55 + index * 1.7) * 0.07 + past * 0.5,
      spot.z + s.lift * 0.75,
    )
    const px = hovered ? journey.pointer.x : 0
    const py = hovered ? journey.pointer.y : 0
    g.rotation.set(
      Math.sin(t * 0.4 + index) * 0.05 - py * 0.16 * s.lift,
      mix(spot.turn + Math.sin(t * 0.33 + index * 2.1) * 0.1, px * 0.3, s.lift) - spot.side * past * 0.9,
      mix(Math.sin(index * 3.7) * 0.085 + Math.sin(t * 0.29 + index) * 0.02, 0, s.lift),
    )
    g.scale.setScalar(1 + s.lift * 0.08)
    const u = front.uniforms
    const held = journey.held === index ? 0 : 1
    u.uFade.value = back.opacity = fade * held
    u.uBlur.value = Math.min(4.5, Math.max(0, (dist - stop - 2) / 4))
    u.uLift.value = s.lift
    u.uDim.value = s.dim
  })

  const open = (e) => {
    if (overUi(e) || journey.cam < 1.6 || journey.cam > 3.4) return
    e.stopPropagation()
    // Hand the photo's exact place on screen to the album, so it can fly out of it.
    const g = group.current
    const a = new THREE.Vector3(-W / 2, H / 2, 0).applyMatrix4(g.matrixWorld).project(camera)
    const b = new THREE.Vector3(W / 2, -H / 2, 0).applyMatrix4(g.matrixWorld).project(camera)
    const rect = {
      cx: (((a.x + b.x) / 2 + 1) / 2) * size.width,
      cy: ((1 - (a.y + b.y) / 2) / 2) * size.height,
      w: (Math.abs(b.x - a.x) / 2) * size.width,
    }
    document.body.classList.remove('is-pointing')
    journey.hover = -1
    sfx.chime()
    setUi({ album: { index, rect } })
  }

  return (
    <group ref={group} visible={false}>
      <mesh
        material={front}
        onClick={open}
        onPointerOver={(e) => {
          if (e.pointerType === 'touch' || overUi(e) || journey.cam < 1.6 || journey.cam > 3.4) return
          e.stopPropagation()
          journey.hover = index
          sfx.tick()
          document.body.classList.add('is-pointing')
        }}
        onPointerOut={() => {
          if (journey.hover !== index) return
          journey.hover = -1
          document.body.classList.remove('is-pointing')
        }}
        renderOrder={PHOTOS - index}
      >
        <planeGeometry args={[W, H, 12, 4]} />
      </mesh>
      <mesh material={back} position={[0, 0, -0.03]} renderOrder={PHOTOS - index - 0.5}>
        <boxGeometry args={[W * 0.985, H * 0.985, 0.03]} />
      </mesh>
    </group>
  )
}

/** A thread of gold that ties every memory to the next. */
function Thread() {
  const { geo, mat } = useMemo(() => {
    const rnd = random(14)
    const points = [new THREE.Vector3(0, 0, 1)]
    for (let i = 0; i < PHOTOS; i++) {
      const s = photoSpot(i, 1)
      points.push(new THREE.Vector3(s.x + s.side * 1.5, 1.5 + rnd() * 0.5, s.z - 0.5))
      points.push(new THREE.Vector3(-s.side * (0.9 + rnd()), -1.7 - rnd() * 0.5, s.z - PHOTO_HALF))
    }
    points.push(new THREE.Vector3(0, 0, photoZ(PHOTOS - 1) - 34))
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
    return {
      geo: new THREE.TubeGeometry(curve, PHOTOS * 60, 0.0085, 5),
      mat: additive({
        uniforms: { uAlpha: { value: 0 } },
        vertexShader: /* glsl */ `
          varying float vU, vDist;
          void main() {
            vU = uv.x;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vDist = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vU, vDist;
          uniform float uTime, uAlpha;
          void main() {
            float bead = pow(0.5 + 0.5 * sin(vU * ${(PHOTOS * 14).toFixed(1)} - uTime * 1.3), 22.0);
            float a = uAlpha * (0.32 + bead) * smoothstep(2.0, 5.5, vDist) * smoothstep(38.0, 8.0, vDist);
            gl_FragColor = vec4(vec3(1.0, 0.66, 0.34) * (0.7 + bead * 1.3), a);
            ${OUTPUT}
          }`,
      }),
    }
  }, [])
  useFrame(() => {
    mat.uniforms.uAlpha.value = presence(1.6, 3.2, 0.3)
  })
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={0} />
}
const PHOTO_HALF = 4.6

export default function GalleryScene() {
  const root = useRef()
  useFrame(() => {
    root.current.visible = (journey.cam > 1.2 && journey.cam < 3.95) || journey.warmup === true
  })
  return (
    <group ref={root}>
      <Thread />
      {memories.map((memory, i) => (
        <Polaroid key={memory.photo ?? i} memory={memory} index={i} />
      ))}
    </group>
  )
}
