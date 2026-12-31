import { motion, useMotionValue, useSpring } from 'framer-motion'
import { useRef } from 'react'
import { sfx } from '../lib/audio'
import { finePointer, reducedMotion } from '../lib/device'

export const Sparkle = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M10.5 3c.7 5.4 3.1 7.8 8.5 8.5-5.4.7-7.8 3.1-8.5 8.5C9.8 14.6 7.4 12.2 2 11.5 7.4 10.8 9.8 8.4 10.5 3Z" />
    <path d="M19 2c.3 2.1 1.2 3 3.3 3.3-2.1.3-3 1.2-3.3 3.3-.3-2.1-1.2-3-3.3-3.3C17.8 5 18.7 4.1 19 2Z" opacity=".8" />
  </svg>
)
export const Heart = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M12 20.5C5 15.7 2.5 12.2 2.5 8.7 2.5 5.9 4.6 4 7 4c2.1 0 3.9 1.2 5 3.2C13.1 5.2 14.9 4 17 4c2.4 0 4.5 1.9 4.5 4.7 0 3.5-2.5 7-9.5 11.8Z" />
  </svg>
)

/** Text drawn for the eye (and free to be split apart) with a clean copy for screen readers. */
export function Spoken({ as: Tag = 'p', text, artRef, className }) {
  return (
    <Tag className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="art" ref={artRef}>
        {text}
      </span>
    </Tag>
  )
}

/** A glass button that leans towards the pointer and carries its own light. */
export function GlowButton({ children, icon, onClick, tone = 'gold', className = '', ...rest }) {
  const ref = useRef()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const spring = { stiffness: 170, damping: 14, mass: 0.35 }
  const sx = useSpring(x, spring)
  const sy = useSpring(y, spring)

  const move = (e) => {
    const box = ref.current.getBoundingClientRect()
    const px = (e.clientX - box.left) / box.width
    const py = (e.clientY - box.top) / box.height
    ref.current.style.setProperty('--mx', `${px * 100}%`)
    ref.current.style.setProperty('--my', `${py * 100}%`)
    if (!finePointer || reducedMotion) return
    x.set((px - 0.5) * 22)
    y.set((py - 0.5) * 16)
  }
  const leave = () => {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.button
      ref={ref}
      type="button"
      className={`glow-button glow-button--${tone} ${className}`}
      style={{ x: sx, y: sy }}
      whileHover={{ scale: 1.045 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
      onPointerMove={move}
      onPointerLeave={leave}
      onPointerEnter={(e) => e.pointerType === 'mouse' && sfx.tick()}
      onClick={(e) => {
        sfx.chime()
        onClick?.(e)
      }}
      {...rest}
    >
      <span className="glow-button__light" aria-hidden="true" />
      <span className="glow-button__label">
        {children}
        {icon}
      </span>
    </motion.button>
  )
}
