import { AnimatePresence } from 'framer-motion'
import { Component, lazy, Suspense, useEffect, useRef } from 'react'
import { gsap, ScrollTrigger } from './animations/gsapAnimations'
import Album from './components/Album'
import Constellation from './components/Constellation'
import CustomCursor from './components/CustomCursor'
import FinalScene from './components/FinalScene'
import Hero from './components/Hero'
import Intro from './components/Intro'
import MemoryGallery from './components/MemoryGallery'
import MusicPlayer from './components/MusicPlayer'
import SecretLetter from './components/SecretLetter'
import StorySection from './components/StorySection'
import WishingSky from './components/WishingSky'
import { setMood } from './lib/audio'
import { webgl } from './lib/device'
import { getUi, journey, setUi, useUi } from './lib/journey'
import { scrollToChapter, startScroll } from './lib/scroll'

const World = lazy(() => import('./scenes/World'))

/** How the score leans in each chapter. */
const MOODS = {
  hero: { piano: 1, pad: 0.85, ambience: 0.5 },
  gallery: { piano: 1, pad: 0.6, ambience: 0.35 },
  story: { piano: 0.75, pad: 1, ambience: 0.7 },
  letter: { piano: 0.7, pad: 0.45, ambience: 0.8 },
  sky: { piano: 0.95, pad: 0.95, ambience: 0.6 },
}

/** If 3D fails for any reason, the words, photos and letter still work. */
class Safety extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    document.documentElement.classList.add('no-webgl')
    setUi({ ready: true })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function App() {
  const phase = useUi((s) => s.phase)
  const run = useUi((s) => s.run)
  const chapter = useUi((s) => s.chapter)
  const curtain = useRef()

  useEffect(() => {
    const stop = startScroll()
    document.fonts.ready.then(() => ScrollTrigger.refresh())
    if (!webgl) {
      document.documentElement.classList.add('no-webgl')
      setUi({ ready: true })
    }
    // Never leave anyone alone with a black screen.
    const patience = window.setTimeout(() => setUi({ ready: true }), 15000)
    return () => {
      stop()
      window.clearTimeout(patience)
    }
  }, [])

  useEffect(() => {
    if (phase === 'inside' && MOODS[chapter]) setMood(MOODS[chapter])
  }, [chapter, phase])

  const replay = () => {
    gsap
      .timeline()
      .to(curtain.current, { autoAlpha: 1, duration: 1.4, ease: 'power2.inOut' })
      .call(() => {
        gsap.killTweensOf(journey)
        Object.assign(journey, { form: 0, enter: 0, bloomHeart: 0, open: 0, warm: 0, wish: 0, gold: 0, flowers: 0, pos: 0, cam: 0 })
        scrollToChapter('hero', { immediate: true })
        setUi({ phase: 'intro', letter: 'sealed', album: null, run: getUi().run + 1 })
      })
      .to(curtain.current, { autoAlpha: 0, duration: 0.8, delay: 0.3 })
  }

  return (
    <>
      {webgl && (
        <Safety>
          <Suspense fallback={null}>
            <World />
          </Suspense>
        </Safety>
      )}
      <div id="veil" aria-hidden="true" />
      <main inert={phase !== 'inside'}>
        {/* GSAP re-parents a section when it pins it, so each one gets a wrapper React can rely on. */}
        <div><Hero /></div>
        <div><MemoryGallery /></div>
        <div><StorySection /></div>
        <div><SecretLetter /></div>
        <div><WishingSky /></div>
        <div><FinalScene onReplay={replay} /></div>
      </main>
      <Constellation />
      <Album />
      <AnimatePresence>{phase !== 'inside' && <Intro key={run} />}</AnimatePresence>
      <MusicPlayer />
      <div className="grain" aria-hidden="true" />
      <div className="curtain" ref={curtain} aria-hidden="true" />
      <CustomCursor />
    </>
  )
}
