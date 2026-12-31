import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useRef, useState } from 'react'
import * as THREE from 'three'
import { quality } from '../lib/device'
import { journey, setUi } from '../lib/journey'
import Atmosphere from './Atmosphere'
import CameraRig from './CameraRig'
import { globals } from './shared'
import FieldScene from './FieldScene'
import FireworksScene, { GoldenRain } from './FireworksScene'
import GalaxyScene from './GalaxyScene'
import GalleryScene from './GalleryScene'
import HeartScene from './HeartScene'
import LetterScene from './LetterScene'
import SkyScene from './SkyScene'
import StoryScene from './StoryScene'

/** A photo studio for the glass: soft lights only the reflections can see. */
function Studio() {
  return (
    <Environment frames={1} resolution={512} environmentIntensity={0.9}>
      <color attach="background" args={['#1a0b26']} />
      <Lightformer form="rect" intensity={5} color="#ffe4cf" position={[-4, 3, 4]} scale={[2.2, 5, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={3.4} color="#ff8fbd" position={[5, 0.5, 2]} scale={[1, 6, 1]} target={[0, 0, 0]} />
      <Lightformer form="rect" intensity={2.6} color="#a98bff" position={[0, -5, 1]} scale={[8, 1.4, 1]} target={[0, 0, 0]} />
      <Lightformer form="ring" intensity={3} color="#fff2e2" position={[1.5, 4, -4]} scale={2.2} target={[0, 0, 0]} />
      <Lightformer form="circle" intensity={1.6} color="#c04c86" position={[0, 0, -6]} scale={5} target={[0, 0, 0]} />
    </Environment>
  )
}

/**
 * Draw every chapter once, off screen, before the curtain rises. Shaders and
 * textures are then already on the GPU and no scroll ever stutters on them.
 */
function Rehearsal({ onDone }) {
  const step = useRef({ frame: 0, compiled: false })
  const { gl, scene, camera } = useThree()

  useFrame(() => {
    const s = step.current
    s.frame++
    // First let the reflections' environment render, since shaders depend on it.
    if (s.frame === 3) {
      // Compile for the same kind of target we will draw into, all in parallel.
      const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
      const before = gl.toneMapping
      if (quality.high) {
        gl.toneMapping = THREE.NoToneMapping
        gl.setRenderTarget(target)
      }
      const done = gl.compileAsync(scene, camera)
      gl.setRenderTarget(null)
      gl.toneMapping = before
      done.catch(() => {}).then(() => {
        target.dispose()
        s.compiled = true
        s.frame = 100
        journey.warmup = true
      })
    }
    if (!s.compiled) return
    if (s.frame === 101) {
      scene.traverse((o) => {
        for (const m of [o.material].flat()) {
          if (!m) continue
          for (const v of [m.map, m.bumpMap, ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) if (v?.isTexture && v.image) gl.initTexture(v)
        }
        if (o.isMesh && o.frustumCulled) {
          o.frustumCulled = false
          o.userData.rehearsed = true
        }
      })
    }
    if (s.frame === 104) {
      scene.traverse((o) => {
        if (o.userData.rehearsed) o.frustumCulled = true
      })
      journey.warmup = false
      performance.mark('universe-ready')
      onDone()
    }
  })
  return null
}

function Effects({ rich }) {
  const on = quality.high && rich
  globals.uLite.value = on ? 0 : 1
  if (!on) return null
  return (
    <EffectComposer multisampling={4} frameBufferType={THREE.HalfFloatType}>
      <Bloom mipmapBlur intensity={0.85} luminanceThreshold={0.62} luminanceSmoothing={0.35} radius={0.72} />
      <Vignette offset={0.22} darkness={0.62} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

export default function World() {
  const [rehearsed, setRehearsed] = useState(false)
  const [level, setLevel] = useState(2) // 2 full, 1 fewer pixels, 0 no bloom

  return (
    <Canvas
      className="world"
      eventSource={document.getElementById('root')}
      eventPrefix="client"
      dpr={level === 2 ? quality.dpr : 1}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false }}
      camera={{ fov: 45, near: 0.1, far: 1200, position: [0, 6, 70] }}
      onCreated={({ gl }) => {
        gl.setClearColor('#050208')
        gl.toneMappingExposure = 1.05
        // Asking for errors forces each shader to finish before the next can start.
        gl.debug.checkShaderErrors = import.meta.env.DEV
      }}
    >
      {rehearsed && <PerformanceMonitor bounds={() => [42, 200]} flipflops={2} onDecline={() => setLevel((l) => Math.max(0, l - 1))} />}
      <CameraRig />
      <Atmosphere />
      <Studio />
      <Suspense fallback={null}>
        <GalaxyScene />
        <HeartScene />
        <GalleryScene />
        <StoryScene />
        <LetterScene />
        <SkyScene />
        <FieldScene />
        <FireworksScene />
        <GoldenRain />
        {!rehearsed && (
          <Rehearsal
            onDone={() => {
              setRehearsed(true)
              setUi({ ready: true })
            }}
          />
        )}
      </Suspense>
      <Effects rich={level > 0} />
    </Canvas>
  )
}
