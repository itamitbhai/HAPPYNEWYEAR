import { useEffect, useRef } from 'react'
import { gsap } from '../animations/gsapAnimations'
import { finePointer, reducedMotion } from '../lib/device'

/** A small star that leaves stardust behind. Mouse only; touch is left alone. */
export default function CustomCursor() {
  const star = useRef()
  const ring = useRef()
  const canvas = useRef()
  const enabled = finePointer && !reducedMotion

  useEffect(() => {
    if (!enabled) return
    const root = document.documentElement
    root.classList.add('has-star-cursor')
    const c = canvas.current.getContext('2d')
    const ringX = gsap.quickTo(ring.current, 'x', { duration: 0.45, ease: 'power3' })
    const ringY = gsap.quickTo(ring.current, 'y', { duration: 0.45, ease: 'power3' })
    const dust = []
    let last = null
    let dirty = false

    const resize = () => {
      canvas.current.width = innerWidth
      canvas.current.height = innerHeight
    }
    const move = (e) => {
      if (e.pointerType === 'touch') return
      const { clientX: x, clientY: y } = e
      star.current.style.transform = `translate(${x}px, ${y}px)`
      ringX(x)
      ringY(y)
      root.classList.add('is-cursor-live')
      root.classList.toggle('is-cursor-hot', !!e.target.closest?.('button, a') || document.body.classList.contains('is-pointing'))
      const travelled = last ? Math.hypot(x - last.x, y - last.y) : 99
      if (travelled > 9 && dust.length < 70) {
        last = { x, y }
        dust.push({ x, y, vx: (Math.random() - 0.5) * 0.5, vy: 0.15 + Math.random() * 0.5, r: 0.6 + Math.random() * 1.7, life: 1, tint: Math.random() > 0.5 ? '245,207,142' : '247,168,196' })
      }
    }
    const gone = () => root.classList.remove('is-cursor-live')
    const down = () => root.classList.add('is-cursor-down')
    const up = () => root.classList.remove('is-cursor-down')
    const draw = () => {
      if (!dust.length && !dirty) return
      c.clearRect(0, 0, innerWidth, innerHeight)
      dirty = dust.length > 0
      for (let i = dust.length - 1; i >= 0; i--) {
        const p = dust[i]
        p.life -= 0.022
        if (p.life <= 0) {
          dust.splice(i, 1)
          continue
        }
        p.x += p.vx
        p.y += p.vy
        c.fillStyle = `rgba(${p.tint},${p.life * 0.75})`
        c.beginPath()
        c.arc(p.x, p.y, p.r * p.life, 0, 6.283)
        c.fill()
      }
    }
    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    root.addEventListener('mouseleave', gone)
    gsap.ticker.add(draw)
    return () => {
      root.classList.remove('has-star-cursor', 'is-cursor-live', 'is-cursor-hot', 'is-cursor-down')
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      root.removeEventListener('mouseleave', gone)
      gsap.ticker.remove(draw)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <div className="cursor" aria-hidden="true">
      <canvas ref={canvas} />
      <div ref={ring} className="cursor__ring">
        <span />
      </div>
      <div ref={star} className="cursor__star">
        <svg viewBox="0 0 24 24">
          <path d="M12 1c.9 7 4 10.1 11 11-7 .9-10.1 4-11 11-.9-7-4-10.1-11-11C8 11.1 11.1 8 12 1Z" />
        </svg>
      </div>
    </div>
  )
}
