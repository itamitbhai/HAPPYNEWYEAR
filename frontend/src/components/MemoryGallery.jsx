import { useRef } from 'react'
import { gsap, pinned, split, useGSAP } from '../animations/gsapAnimations'
import { gallery } from '../data/content'
import { memories } from '../data/memories'
import { finePointer, webgl } from '../lib/device'
import { setUi } from '../lib/journey'
import { photoUrl } from '../lib/photos'
import { GlowButton, Spoken } from './ui'

export default function MemoryGallery() {
  const root = useRef()
  const title = useRef()

  useGSAP(
    () => {
      const { chars, revert } = split(title.current)
      const n = memories.length
      const tl = gsap.timeline({ scrollTrigger: pinned('gallery', root.current, Math.max(1.5, n * 0.85)) })
      // Scrub the caption bar in and out; the photographs move with the camera.
      tl.fromTo(chars, { opacity: 0, x: (i) => 26 + i * 5, skewX: -18 }, { opacity: 1, x: 0, skewX: 0, duration: 0.05, stagger: 0.0016, ease: 'power2.out' }, 0)
        .fromTo('.gallery__side', { autoAlpha: 0, x: 60 }, { autoAlpha: 1, x: 0, duration: 0.05, ease: 'power2.out' }, 0.03)
        .to(chars, { opacity: 0, x: (i) => -26 - (chars.length - i) * 5, skewX: 18, duration: 0.05, stagger: 0.0016, ease: 'power2.in' }, 0.9)
        .to('.gallery__side', { autoAlpha: 0, x: 60, duration: 0.05 }, 0.9)
        .set({}, {}, 1)
      return revert
    },
    { scope: root },
  )

  const open = (index, el) => {
    const box = el?.getBoundingClientRect()
    setUi({ album: { index, rect: box && { cx: box.left + box.width / 2, cy: box.top + box.height / 2, w: box.width } } })
  }

  return (
    <section ref={root} id="gallery" className="chapter gallery">
      {!webgl && (
        <div className="gallery__flat">
          {memories.map((m, i) => (
            <button key={m.photo ?? i} type="button" onClick={(e) => open(i, e.currentTarget)}>
              <img src={photoUrl(m)} alt={m.caption} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <div className="gallery__bar">
        <Spoken as="h2" text={gallery.title} artRef={title} className="gallery__title" />
        <div className="gallery__side">
          <p>{finePointer ? gallery.hint.replace('Tap', 'Click') : gallery.hint}</p>
          <GlowButton tone="quiet" onClick={() => open(0)}>
            {gallery.openAlbum}
          </GlowButton>
        </div>
      </div>
    </section>
  )
}
