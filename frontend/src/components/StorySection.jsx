import { useRef } from 'react'
import { gsap, pinned, sentences, split, useGSAP } from '../animations/gsapAnimations'
import { story } from '../data/content'
import { reducedMotion } from '../lib/device'
import { Spoken } from './ui'

export default function StorySection() {
  const root = useRef()
  const lines = useRef([])

  useGSAP(
    () => {
      const n = story.lines.length
      const tl = gsap.timeline({ scrollTrigger: pinned('story', root.current, n * 0.95) })
      const undo = []
      lines.current.forEach((el, i) => {
        const voice = sentences[i % sentences.length]
        tl.set(el, { visibility: 'visible' }, i + 0.05)
        if (reducedMotion) {
          tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2 }, i + 0.06).to(el, { opacity: 0, duration: 0.12 }, i + 0.86)
        } else {
          const pieces = split(el, voice.types)
          undo.push(pieces.revert)
          voice.arrive(tl, el, pieces, i + 0.06)
          voice.leave(tl, el, pieces, i + 0.8)
        }
        tl.set(el, { visibility: 'hidden' }, i + 1)
      })
      return () => undo.forEach((fn) => fn())
    },
    { scope: root },
  )

  return (
    <section ref={root} id="story" className="chapter story">
      <div className="story__stage">
        {story.lines.map((text, i) => (
          <Spoken key={text} text={text} className="story__line" artRef={(el) => (lines.current[i] = el)} />
        ))}
      </div>
    </section>
  )
}
