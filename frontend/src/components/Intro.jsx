import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { gather, gsap, moveWorld, scatter, split, useGSAP } from '../animations/gsapAnimations'
import { intro } from '../data/content'
import { prepareMusic, setMood, sfx, startMusic } from '../lib/audio'
import { reducedMotion } from '../lib/device'
import { setUi, useUi } from '../lib/journey'
import { lockScroll } from '../lib/scroll'
import { GlowButton, Sparkle, Spoken } from './ui'

/** Black. One star. Then everything else. */
export default function Intro() {
  const root = useRef()
  const star = useRef()
  const lines = useRef([])
  const [asking, setAsking] = useState(false)
  const ready = useUi((s) => s.ready)
  const leaving = useUi((s) => s.phase !== 'intro')

  useEffect(() => lockScroll(), [])

  useGSAP(
    () => {
      gsap.fromTo(star.current, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 2.2, ease: 'power2.out', delay: 0.3 })
      gsap.to(star.current.firstChild, { scale: 1.5, opacity: 0.6, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: -1 })
    },
    { scope: root },
  )

  useEffect(() => {
    if (ready) prepareMusic()
  }, [ready])

  const { contextSafe } = useGSAP(
    () => {
      if (!ready) return
      const pieces = lines.current.map((el) => split(el))
      const last = pieces.length - 1
      if (reducedMotion) {
        gsap.set(lines.current.slice(0, last), { display: 'none' })
        moveWorld({ form: 1, duration: 1.2 })
        gsap.to(star.current, { opacity: 0, duration: 1 })
        gsap.set(lines.current[last], { visibility: 'visible' })
        gsap.fromTo(lines.current[last], { opacity: 0 }, { opacity: 1, duration: 1.2, onComplete: () => setAsking(true) })
        return () => pieces.forEach((p) => p.revert())
      }
      const tl = gsap.timeline({ delay: 1.6 })
      // the star opens, and the galaxy unwinds from it
      tl.to(star.current, { scale: 5, opacity: 0, duration: 2.4, ease: 'power2.in' }, 0)
      moveWorld({ form: 1, delay: 2, duration: 7.5, ease: 'power1.inOut' })
      let at = 2.8
      pieces.forEach(({ chars }, i) => {
        tl.set(lines.current[i], { visibility: 'visible' }, at).add(gather(chars), at)
        at += 4.8
        if (i < last) {
          tl.add(scatter(chars), at)
          at += 1.5
        }
      })
      tl.call(() => setAsking(true), null, at - 1.9)
      return () => pieces.forEach((p) => p.revert())
    },
    { scope: root, dependencies: [ready] },
  )

  const enter = contextSafe(() => {
    if (leaving) return
    setUi({ phase: 'entering' })
    startMusic().then(() => {
      setMood({ piano: 1, pad: 0.85, ambience: 0.6 })
      sfx.whoosh()
    })
    const short = reducedMotion
    scatter(root.current.querySelectorAll('.char'), short ? 0.3 : 0.9)
    moveWorld({ form: 1, duration: 0.6 })
    moveWorld({ enter: 1, duration: short ? 0.01 : 4.8, ease: 'power2.inOut' })
    moveWorld({ bloomHeart: 1, delay: short ? 0 : 3.1, duration: short ? 0.8 : 3, ease: 'power3.out' })
    window.setTimeout(() => setUi({ phase: 'inside' }), short ? 300 : 4300)
  })

  return (
    <motion.div ref={root} className="intro" exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
      <div ref={star} className="intro__star" aria-hidden="true">
        <span />
      </div>
      <div className="intro__words">
        {intro.lines.map((text, i) => (
          <Spoken key={text} text={text} className="intro__line" artRef={(el) => (lines.current[i] = el)} />
        ))}
        <div className="intro__action">
          {asking && !leaving && (
            <motion.div initial={{ opacity: 0, scale: 0.7, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 90, damping: 13 }}>
              <GlowButton className="is-breathing" onClick={enter} icon={<Sparkle />}>
                {intro.button}
              </GlowButton>
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  )
}
