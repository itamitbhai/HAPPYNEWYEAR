import { useRef } from 'react'
import { focus, gsap, pinned, rise, split, useGSAP } from '../animations/gsapAnimations'
import { hero, NAME } from '../data/content'
import { reducedMotion } from '../lib/device'
import { useUi } from '../lib/journey'
import { Spoken } from './ui'

export default function Hero() {
  const root = useRef()
  const title = useRef()
  const line = useRef()
  const hint = useRef()
  const inside = useUi((s) => s.phase === 'inside')
  const run = useUi((s) => s.run)
  const greeting = NAME ? `${hero.greeting}, ${NAME}` : hero.greeting

  // Leaving: the title opens like a door and we walk through.
  useGSAP(
    () => {
      const tl = gsap.timeline({ scrollTrigger: pinned('hero', root.current, 1.1) })
      tl.to('.hero__hint', { autoAlpha: 0, duration: 0.15 }, 0)
        .to('.hero__line', { autoAlpha: 0, y: -30, duration: 0.35 }, 0.12)
        .to('.hero__title', { letterSpacing: reducedMotion ? 0 : '0.34em', autoAlpha: 0, scale: reducedMotion ? 1 : 1.12, duration: 0.55, ease: 'power1.in' }, 0.25)
        .set({}, {}, 1)
    },
    { scope: root },
  )

  // Arriving.
  useGSAP(
    () => {
      const targets = [title.current, line.current, hint.current]
      if (!inside) {
        gsap.set(targets, { opacity: 0 })
        return
      }
      gsap.set(targets, { opacity: 1 })
      if (reducedMotion) {
        gsap.from(targets, { opacity: 0, duration: 1 })
        return
      }
      const a = split(title.current)
      const b = split(line.current, 'words')
      rise(a.chars, { delay: 0.1 })
      focus(b.words, { delay: 1.1 })
      gsap.from(hint.current, { opacity: 0, y: -14, duration: 1.2, delay: 2.6 })
      return () => {
        a.revert()
        b.revert()
      }
    },
    { scope: root, dependencies: [inside, run], revertOnUpdate: true },
  )

  return (
    <section ref={root} id="hero" className="chapter hero">
      <div className="hero__words">
        <div className="hero__title">
          <h1>
            <span className="sr-only">
              {greeting} {hero.year}
            </span>
            <span ref={title} aria-hidden="true" className="art">
              {greeting}
            </span>
            <span aria-hidden="true" className="hero__year-fallback">
              {hero.year}
            </span>
          </h1>
        </div>
        <Spoken text={hero.line} artRef={line} className="hero__line" />
      </div>
      <div className="hero__hint" aria-hidden="true">
        <div ref={hint} className="hero__hint-inner">
          <span>{hero.scrollHint}</span>
          <svg viewBox="0 0 24 60">
            <path d="M12 2v44" />
            <circle cx="12" cy="8" r="2.6" />
          </svg>
        </div>
      </div>
    </section>
  )
}
