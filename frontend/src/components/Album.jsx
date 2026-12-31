import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from '../animations/gsapAnimations'
import { memories } from '../data/memories'
import { sfx } from '../lib/audio'
import { reducedMotion } from '../lib/device'
import { journey, setUi, useUi } from '../lib/journey'
import { photoUrl } from '../lib/photos'
import { lockScroll } from '../lib/scroll'

/** One memory, held close. Everything behind it falls out of focus. */
function Open({ start }) {
  const [index, setIndex] = useState(start.index)
  const dialog = useRef()
  const card = useRef()
  const busy = useRef(false)
  const first = useRef(true)
  const direction = useRef(1)
  const drag = useRef(null)
  const memory = memories[index]
  const many = memories.length > 1

  useEffect(() => {
    const before = document.activeElement
    const release = lockScroll()
    journey.held = start.index
    dialog.current.focus({ preventScroll: true })
    return () => {
      release()
      journey.held = -1
      before?.focus?.({ preventScroll: true })
    }
  }, [start.index])

  // Fly out of the 3D scene on opening; turn over like a page after that.
  useLayoutEffect(() => {
    const el = card.current
    let tween
    if (reducedMotion) tween = gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.3 })
    else if (first.current && start.rect) {
      const box = el.getBoundingClientRect()
      const { cx, cy, w } = start.rect
      tween = gsap.fromTo(
        el,
        { x: cx - (box.left + box.width / 2), y: cy - (box.top + box.height / 2), scale: w / box.width, rotation: 0 },
        { x: 0, y: 0, scale: 1, rotation: -1.4, duration: 1, ease: 'expo.out', clearProps: 'willChange' },
      )
    } else {
      const d = direction.current
      tween = gsap.fromTo(el, { x: d * innerWidth * 0.55, y: 40, rotationY: d * -65, rotation: d * 9, opacity: 0, scale: 0.82 }, { x: 0, y: 0, rotationY: 0, rotation: index % 2 ? 1.4 : -1.4, opacity: 1, scale: 1, duration: 0.75, ease: 'power3.out' })
    }
    first.current = false
    busy.current = false
    return () => tween.kill()
  }, [index, start])

  const go = (step) => {
    if (busy.current || !many) return
    busy.current = true
    direction.current = step
    sfx.tick()
    const next = () => setIndex((i) => (i + step + memories.length) % memories.length)
    if (reducedMotion) return next()
    gsap.to(card.current, { x: -step * innerWidth * 0.55, y: -20, rotationY: step * 60, rotation: -step * 10, opacity: 0, scale: 0.82, duration: 0.36, ease: 'power2.in', overwrite: true, onComplete: next })
  }
  const close = () => setUi({ album: null })

  const keys = (e) => {
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === 'Tab') {
      const items = [...dialog.current.querySelectorAll('button')]
      const at = items.indexOf(document.activeElement)
      e.preventDefault()
      items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
    }
  }

  return (
    <motion.div
      ref={dialog}
      className="album"
      role="dialog"
      aria-modal="true"
      aria-label={`Memory ${index + 1} of ${memories.length}`}
      tabIndex={-1}
      data-lenis-prevent
      onKeyDown={keys}
      onClick={(e) => e.target === e.currentTarget && close()}
      onPointerDown={(e) => (drag.current = e.clientX)}
      onPointerUp={(e) => {
        const moved = drag.current === null ? 0 : e.clientX - drag.current
        drag.current = null
        if (Math.abs(moved) > 60) go(moved < 0 ? 1 : -1)
      }}
      initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
      animate={{ opacity: 1, backdropFilter: 'blur(22px)' }}
      exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
      transition={{ duration: 0.55 }}
    >
      <figure ref={card} className="album__card">
        <img src={photoUrl(memory)} alt="" draggable="false" />
        <figcaption>{memory.caption}</figcaption>
      </figure>
      <button type="button" className="round album__close" onClick={close} aria-label="Close">
        <X />
      </button>
      {many && (
        <>
          <button type="button" className="round album__prev" onClick={() => go(-1)} aria-label="Previous memory">
            <ChevronLeft />
          </button>
          <button type="button" className="round album__next" onClick={() => go(1)} aria-label="Next memory">
            <ChevronRight />
          </button>
        </>
      )}
    </motion.div>
  )
}

export default function Album() {
  const album = useUi((s) => s.album)
  return <AnimatePresence>{album && <Open key="album" start={album} />}</AnimatePresence>
}
