import { useEffect, useRef } from 'react'
import { gsap } from '../animations/gsapAnimations'
import { chapters } from '../data/content'
import { CHAPTERS, journey, useUi } from '../lib/journey'
import { scrollToChapter } from '../lib/scroll'

const STARS = [[30, 10], [16, 62], [36, 112], [20, 164], [34, 218], [22, 268]]

/** Where you are, drawn as a constellation that completes itself. */
export default function Constellation() {
  const path = useRef()
  const current = useUi((s) => s.chapter)
  const inside = useUi((s) => s.phase === 'inside')

  useEffect(() => {
    // The line reaches each star exactly as its chapter begins.
    const lengths = STARS.slice(1).map(([x, y], i) => Math.hypot(x - STARS[i][0], y - STARS[i][1]))
    const total = lengths.reduce((a, b) => a + b, 0)
    let last = -1
    const draw = () => {
      if (Math.abs(journey.cam - last) < 0.002) return
      last = journey.cam
      const at = Math.min(CHAPTERS.length - 1, last / 2)
      const k = Math.floor(at)
      const drawn = lengths.slice(0, k).reduce((a, b) => a + b, 0) + (lengths[k] ?? 0) * (at - k)
      path.current.style.strokeDashoffset = total - drawn
    }
    path.current.style.strokeDasharray = total
    gsap.ticker.add(draw)
    return () => gsap.ticker.remove(draw)
  }, [])

  const d = `M${STARS.map((p) => p.join(' ')).join('L')}`
  const active = CHAPTERS.indexOf(current)
  return (
    <nav className={`constellation ${inside ? 'is-shown' : ''}`} aria-label="Chapters" inert={!inside}>
      <svg viewBox="0 0 50 280" aria-hidden="true">
        <path d={d} className="constellation__faint" />
        <path d={d} className="constellation__line" ref={path} />
      </svg>
      {CHAPTERS.map((id, i) => (
        <button key={id} type="button" style={{ left: STARS[i][0], top: STARS[i][1] }} className={i <= active ? 'is-lit' : ''} aria-current={id === current ? 'step' : undefined} onClick={() => scrollToChapter(id)}>
          <span className="constellation__star" />
          <span className="constellation__name">{chapters[id]}</span>
        </button>
      ))}
    </nav>
  )
}
