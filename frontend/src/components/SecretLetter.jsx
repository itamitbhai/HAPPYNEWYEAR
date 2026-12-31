import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { focus, gsap, moveWorld, pinned, split, useGSAP } from '../animations/gsapAnimations'
import { letter } from '../data/content'
import { setMood, sfx } from '../lib/audio'
import { reducedMotion } from '../lib/device'
import { journey, setUi, useUi } from '../lib/journey'
import { lockScroll } from '../lib/scroll'
import { GlowButton, Heart, Spoken } from './ui'

const Words = ({ text }) =>
  text.split(' ').map((word, i) => (
    <span key={i}>
      <span className="ink">{word}</span>{' '}
    </span>
  ))

/** The letter, written in front of you by an unhurried hand. */
function Sheet({ onClose }) {
  const scroller = useRef()
  const paper = useRef()
  const pen = useRef()
  const timeline = useRef()
  const [written, setWritten] = useState(reducedMotion)

  useEffect(() => {
    scroller.current.focus({ preventScroll: true })
  }, [])

  useGSAP(
    () => {
      if (reducedMotion) return
      const box = paper.current
      const size = parseFloat(getComputedStyle(box).fontSize)
      const tl = gsap.timeline({ delay: 1.1, onComplete: () => setWritten(true) })
      timeline.current = tl

      // Read every position first, then build, so layout is only measured once.
      const origin = box.getBoundingClientRect()
      const scale = origin.width / box.offsetWidth || 1
      const strokes = [...box.querySelectorAll('.ink')].map((el) => {
        const r = el.getBoundingClientRect()
        return { el, text: el.textContent, x: (r.left - origin.left) / scale, y: (r.top - origin.top + r.height * 0.6) / scale, w: r.width / scale }
      })

      let line = null
      strokes.forEach(({ el, text, x, y, w }) => {
        if (line !== null && Math.abs(y - line) > size * 2) tl.to({}, { duration: 0.45 }) // a breath between paragraphs
        const jump = line === null || Math.abs(y - line) > 4
        line = y
        const time = Math.max(0.07, w / (size * 9.5))
        tl.to(pen.current, { x, y, duration: jump ? 0.16 : 0.035, ease: 'power1.inOut' })
          .fromTo(el, { clipPath: 'polygon(-8% -30%, -8% -30%, -14% 140%, -14% 140%)' }, { clipPath: 'polygon(-8% -30%, 118% -30%, 108% 140%, -14% 140%)', duration: time, ease: 'none' })
          .to(pen.current, { x: x + w, duration: time, ease: 'none' }, '<')
        if (/[.!?…]$/.test(text)) tl.to({}, { duration: 0.32 })
        else if (/,$/.test(text)) tl.to({}, { duration: 0.17 })
      })
      gsap.set(strokes.map((s) => s.el), { clipPath: 'polygon(-8% -30%, -8% -30%, -14% 140%, -14% 140%)' })

      const heart = box.querySelector('.letter__heart path')
      const length = heart.getTotalLength()
      const h = heart.getBoundingClientRect()
      gsap.set(heart, { strokeDasharray: length, strokeDashoffset: length })
      tl.to(pen.current, { x: (h.left - origin.left + h.width / 2) / scale, y: (h.bottom - origin.top) / scale, duration: 0.25 })
        .to(heart, { strokeDashoffset: 0, duration: 1.3, ease: 'power1.inOut' })
        .to(pen.current, { opacity: 0, scale: 3, duration: 0.7 }, '-=0.2')

      // Keep the pen in view until the reader takes over.
      const view = scroller.current
      let following = true
      const stop = () => (following = false)
      const events = ['wheel', 'touchstart', 'keydown']
      events.forEach((name) => view.addEventListener(name, stop, { passive: true }))
      const follow = () => {
        if (!following) return
        const y = pen.current.getBoundingClientRect().top - view.getBoundingClientRect().top
        const over = y - view.clientHeight * 0.6
        if (over > 0) view.scrollTop += over * 0.045
      }
      gsap.ticker.add(follow)
      return () => {
        gsap.ticker.remove(follow)
        events.forEach((name) => view.removeEventListener(name, stop))
      }
    },
    { scope: scroller },
  )

  return (
    <motion.div
      ref={scroller}
      className="letter"
      role="dialog"
      aria-modal="true"
      aria-label={letter.greeting}
      tabIndex={-1}
      data-lenis-prevent
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
        if (e.key === 'Tab') {
          const items = [...scroller.current.querySelectorAll('button')]
          e.preventDefault()
          items[(items.indexOf(document.activeElement) + 1) % items.length]?.focus()
        }
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
    >
      <motion.article
        className="letter__paper"
        initial={reducedMotion ? false : { scale: 0.72, y: 40, rotate: 0 }}
        animate={{ scale: 1, y: 0, rotate: -0.6 }}
        exit={reducedMotion ? {} : { scale: 0.5, y: 120, rotate: 3 }}
        transition={{ type: 'spring', stiffness: 60, damping: 15 }}
      >
        <div className="letter__text" ref={paper}>
          <p className="letter__greeting">
            <Words text={letter.greeting} />
          </p>
          {letter.paragraphs.map((text) => (
            <p key={text}>
              <Words text={text} />
            </p>
          ))}
          <p className="letter__closing">
            <Words text={letter.closing} />
            <svg className="letter__heart" viewBox="0 0 60 52" aria-hidden="true">
              <path d="M31 47C16 37 5 27 6 16 7 6 20 3 29 16 35 4 50 3 54 13c4 11-9 24-25 35" />
            </svg>
          </p>
          {letter.signature && (
            <p className="letter__signature">
              <Words text={letter.signature} />
            </p>
          )}
          {!reducedMotion && (
            <span className="letter__pen" ref={pen} aria-hidden="true">
              <span />
            </span>
          )}
        </div>
      </motion.article>
      <div className="letter__actions">
        {!written && (
          <button type="button" className="text-button" onClick={() => timeline.current?.progress(1)}>
            {letter.finish}
          </button>
        )}
        <button type="button" className={`text-button ${written ? 'is-ready' : ''}`} onClick={onClose}>
          {letter.close}
        </button>
      </div>
    </motion.div>
  )
}

export default function SecretLetter() {
  const root = useRef()
  const tease = useRef()
  const release = useRef(null)
  const state = useUi((s) => s.letter)
  const run = useUi((s) => s.run)
  const waiting = state === 'sealed' || state === 'read'
  const [opened, setOpened] = useState(false)

  useGSAP(
    () => {
      const { words, revert } = split(tease.current, 'words')
      const tl = gsap.timeline({ scrollTrigger: pinned('letter', root.current, 1.5) })
      if (reducedMotion) tl.fromTo(tease.current, { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.02)
      // hesitant: each word waits a little longer than the last
      else tl.add(focus(words, { duration: 0.08, stagger: { amount: 0.16, ease: 'power1.in' } }), 0.02)
      tl.fromTo('.secret__action', { autoAlpha: 0, scale: 0.8, y: 20 }, { autoAlpha: 1, scale: 1, y: 0, duration: 0.09, ease: 'back.out(1.8)' }, 0.24)
        .to('.secret__words', { autoAlpha: 0, y: 70, duration: 0.12, ease: 'power2.in' }, 0.88)
        .set({}, {}, 1)
      return revert
    },
    { scope: root },
  )

  // Opening is a small film: lock the page, break the seal, follow the letter out.
  useEffect(() => {
    if (state !== 'opening') return
    setOpened(true)
    release.current = lockScroll()
    sfx.envelope()
    setMood({ piano: 0.95, pad: 0.35, ambience: 0.15 })
    if (reducedMotion) {
      journey.open = 1
      journey.warm = 1
      setUi({ letter: 'reading' })
      return
    }
    moveWorld({ open: 1, duration: 4.6, ease: 'none' })
    moveWorld({ warm: 1, delay: 0.9, duration: 3.4, ease: 'sine.inOut' })
    const id = window.setTimeout(() => setUi({ letter: 'reading' }), 4150)
    return () => window.clearTimeout(id)
  }, [state])

  const close = () => {
    setUi({ letter: 'read' })
    moveWorld({ open: 0, duration: reducedMotion ? 0.01 : 2.4, ease: 'power2.inOut' })
    moveWorld({ warm: 0, duration: 2.8, ease: 'sine.inOut' })
    setMood({ piano: 1, pad: 0.8, ambience: 0.5 })
    release.current?.()
    release.current = null
    root.current?.querySelector('button')?.focus({ preventScroll: true })
  }

  useEffect(() => setOpened(false), [run])

  return (
    <>
      <section ref={root} id="letter" className="chapter secret">
        <div className="secret__words">
          <motion.div className="secret__inner" animate={{ opacity: waiting ? 1 : 0, y: waiting ? 0 : 40 }} transition={{ duration: 0.8, delay: state === 'read' ? 1.5 : 0 }} inert={!waiting}>
            <Spoken as="h2" text={letter.tease} artRef={tease} className="secret__tease" />
            <div className="secret__action">
              <GlowButton tone="rose" icon={<Heart />} onClick={() => setUi({ letter: 'opening' })}>
                {opened ? letter.buttonAgain : letter.button}
              </GlowButton>
            </div>
          </motion.div>
        </div>
      </section>
      {createPortal(<AnimatePresence>{state === 'reading' && <Sheet key="sheet" onClose={close} />}</AnimatePresence>, document.body)}
    </>
  )
}
