import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { gsap, moveWorld, pinned, split, useGSAP } from '../animations/gsapAnimations'
import { sky } from '../data/content'
import { setMood } from '../lib/audio'
import { finePointer, reducedMotion } from '../lib/device'
import { firework, useUi } from '../lib/journey'
import { lockScroll } from '../lib/scroll'
import { GlowButton, Sparkle, Spoken } from './ui'

const pick = (list) => list[Math.floor(Math.random() * list.length)]

export default function WishingSky() {
  const root = useRef()
  const title = useRef()
  const wish = useRef()
  const [phase, setPhase] = useState('waiting') // waiting | wishing | granted
  const run = useUi((s) => s.run)
  const stopWish = useRef(null)

  useGSAP(
    () => {
      const { chars, revert } = split(title.current)
      const tl = gsap.timeline({ scrollTrigger: pinned('sky', root.current, 1.7) })
      // letters switch on like windows, or stars
      tl.fromTo(chars, { opacity: 0 }, { opacity: 1, duration: 0.03, stagger: { amount: 0.14, from: 'random' } }, 0.02)
        .fromTo('.sky__rest', { autoAlpha: 0, y: 46 }, { autoAlpha: 1, y: 0, duration: 0.12, ease: 'power3.out' }, 0.12)
        .to('.sky__words', { autoAlpha: 0, duration: 0.1 }, 0.9)
        .set({}, {}, 1)
      return revert
    },
    { scope: root },
  )

  const light = (e) => {
    if (e.target.closest('button')) return
    firework((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1), { power: 8 + Math.random() * 3, duration: 1.7 })
  }

  const { contextSafe } = useGSAP({ scope: root })
  const makeWish = contextSafe(() => {
    if (phase === 'wishing') return
    setPhase('wishing')
    setMood({ piano: 1, pad: 1, ambience: 0.35 })
    const release = lockScroll()
    const { words, revert } = split(wish.current, 'words')
    const rise = reducedMotion ? 0.01 : 4.2
    moveWorld({ wish: 1, duration: rise, ease: 'sine.inOut' })
    moveWorld({ gold: 1, delay: 1.8, duration: 2.6, ease: 'power1.in' })

    const tl = gsap.timeline({
      onComplete: () => {
        revert()
        setPhase('granted')
        moveWorld({ wish: 0, duration: rise, ease: 'sine.inOut' })
        moveWorld({ gold: 0, duration: 4 })
        release()
        stopWish.current = null
      },
    })
    if (!reducedMotion) {
      for (let i = 0; i < 9; i++) {
        tl.call(
          () => firework((Math.random() * 2 - 1) * 0.72, 0.1 + Math.random() * 0.62, { rocket: true, power: 13 + Math.random() * 7, duration: 2.6, scheme: pick(['gold', 'gold', 'blush', 'lavender']), shape: pick(['sphere', 'sphere', 'ring']) }),
          null,
          0.7 + i * 0.48,
        )
      }
      tl.call(() => firework(0, 0.36, { rocket: true, shape: 'heart', scheme: 'blush', power: 19, duration: 3.6 }), null, 5.3)
    }
    tl.set(wish.current, { visibility: 'visible' }, 2.6)
      .fromTo(words, { opacity: 0, y: -70, scale: 1.5, filter: 'blur(16px)' }, { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 1.5, ease: 'power3.out', stagger: 0.17 }, 2.6)
      .to(words, { opacity: 0, y: -30, duration: 1.1, ease: 'power2.in', stagger: 0.04 }, 9)
      .set(wish.current, { visibility: 'hidden' })
    stopWish.current = () => {
      tl.kill()
      revert()
      release()
    }
  })

  useEffect(() => {
    setPhase('waiting')
    return () => stopWish.current?.()
  }, [run])

  const idle = phase !== 'wishing'
  return (
    <section ref={root} id="sky" className="chapter sky" onClick={light}>
      <Spoken text={sky.wish} artRef={wish} className="sky__wish" />
      <div className="sky__words">
        <motion.div className="sky__inner" animate={{ opacity: idle ? 1 : 0, y: idle ? 0 : 30 }} transition={{ duration: 0.7 }} inert={!idle}>
          <Spoken as="h2" text={sky.title} artRef={title} className="sky__title" />
          <div className="sky__rest">
            <p>{finePointer ? sky.hint.replace('Tap', 'Click') : sky.hint}</p>
            <GlowButton icon={<Sparkle />} onClick={makeWish}>
              {phase === 'granted' ? sky.buttonAgain : sky.button}
            </GlowButton>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
