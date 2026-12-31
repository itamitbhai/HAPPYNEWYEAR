import { RotateCcw } from 'lucide-react'
import { useRef } from 'react'
import { focus, gsap, moveWorld, rise, ScrollTrigger, split, useGSAP } from '../animations/gsapAnimations'
import { ending } from '../data/content'
import { setMood } from '../lib/audio'
import { reducedMotion } from '../lib/device'
import { firework, useUi } from '../lib/journey'
import { Heart, Spoken } from './ui'

export default function FinalScene({ onReplay }) {
  const root = useRef()
  const first = useRef()
  const second = useRef()
  const greeting = useRef()
  const blessing = useRef()
  const run = useUi((s) => s.run)

  // Marks where the journey ends.
  useGSAP(
    () => {
      ScrollTrigger.create({ id: 'ending', trigger: root.current, start: 'clamp(top top)', end: 'clamp(bottom bottom)' })
    },
    { scope: root },
  )

  // The last scene runs on its own time, not on the scroll wheel.
  useGSAP(
    () => {
      const all = '.ending__last, .ending__foot'
      if (reducedMotion) {
        ScrollTrigger.create({ trigger: root.current, start: 'top 20%', once: true, onEnter: () => moveWorld({ flowers: 1, duration: 1.5 }) })
        gsap.set([first.current, second.current], { display: 'none' })
        gsap.set([greeting.current, blessing.current, '.ending__heart'], { opacity: 1 })
        gsap.set(all, { autoAlpha: 1 })
        return
      }
      const a = split(first.current)
      const b = split(second.current, 'words')
      const c = split(greeting.current)
      const d = split(blessing.current, 'words')
      gsap.set(all, { autoAlpha: 0 })

      const tl = gsap.timeline({ paused: true })
      tl.call(() => {
        setMood({ piano: 1, pad: 1, ambience: 0.3 })
        moveWorld({ flowers: 0.4, duration: 5, ease: 'sine.inOut' })
      }, null, 0.05)
        .set(first.current, { visibility: 'visible' }, 0.6)
        .fromTo(a.chars, { opacity: 0, y: 26, rotation: 12 }, { opacity: 1, y: 0, rotation: 0, duration: 1.5, ease: 'power3.out', stagger: 0.045 }, 0.6)
        .to(a.chars, { opacity: 0, y: () => gsap.utils.random(-90, -30), x: () => gsap.utils.random(-30, 30), duration: 1.6, ease: 'power1.in', stagger: { amount: 0.6, from: 'random' } }, 4.9)
        // the field wakes up on the second line
        .call(() => moveWorld({ flowers: 1, duration: 5.5, ease: 'sine.inOut' }), null, 6.6)
        .set(second.current, { visibility: 'visible' }, 6.9)
        .add(focus(b.words, { duration: 1.9, stagger: 0.26 }), 6.9)
        .to(b.words, { opacity: 0, filter: 'blur(12px)', duration: 1.5, ease: 'power1.in', stagger: 0.06 }, 11.4)
        // and then a moment of nothing but the field
        .set('.ending__last', { autoAlpha: 1 }, 14.6)
        .add(rise(c.chars, { duration: 1.9 }), 14.6)
        .fromTo('.ending__heart', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.4, ease: 'elastic.out(1, 0.45)' }, 16.1)
        .call(() => firework(0, 0.5, { rocket: true, shape: 'heart', scheme: 'blush', power: 15, duration: 3.4, distance: 95 }), null, 15.6)
        .call(() => firework(-0.55, 0.42, { rocket: true, power: 13, duration: 2.8, distance: 100 }), null, 17)
        .call(() => firework(0.5, 0.36, { rocket: true, scheme: 'lavender', shape: 'ring', power: 13, duration: 2.8, distance: 100 }), null, 17.7)
        .add(focus(d.words, { duration: 1.6, stagger: 0.42 }), 17.1)
        .fromTo('.ending__foot', { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 1.8, ease: 'power2.out' }, 19.6)

      ScrollTrigger.create({ trigger: root.current, start: 'top 12%', once: true, onEnter: () => tl.play() })
      return () => [a, b, c, d].forEach((s) => s.revert())
    },
    { scope: root, dependencies: [run], revertOnUpdate: true },
  )

  return (
    <section ref={root} id="ending" className="chapter ending">
      <div className="ending__stage">
        <Spoken text={ending.first} artRef={first} className="ending__line" />
        <Spoken text={ending.second} artRef={second} className="ending__line" />
        <div className="ending__last">
          <h2 className="ending__greeting">
            <span className="sr-only">{ending.greeting}</span>
            <span className="art" ref={greeting} aria-hidden="true">
              {ending.greeting}
            </span>
            <Heart className="ending__heart" />
          </h2>
          <Spoken text={ending.blessing} artRef={blessing} className="ending__blessing" />
        </div>
      </div>
      <footer className="ending__foot">
        <p>{ending.footer}</p>
        <button type="button" className="text-button" onClick={onReplay}>
          <RotateCcw aria-hidden="true" />
          {ending.replay}
        </button>
      </footer>
    </section>
  )
}
