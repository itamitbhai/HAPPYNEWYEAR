import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { reducedMotion } from './device'
import { readScroll } from './journey'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })

let lenis = null
let locks = 0

export function startScroll() {
  history.scrollRestoration = 'manual'
  window.scrollTo(0, 0)

  const read = () => readScroll(window.scrollY)
  let raf
  if (!reducedMotion) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.1 })
    lenis.on('scroll', ScrollTrigger.update)
    raf = (t) => lenis.raf(t * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)
    if (locks) lenis.stop()
  }
  window.addEventListener('scroll', read, { passive: true })
  ScrollTrigger.addEventListener('refresh', read)
  read()

  return () => {
    window.removeEventListener('scroll', read)
    ScrollTrigger.removeEventListener('refresh', read)
    if (raf) gsap.ticker.remove(raf)
    lenis?.destroy()
    lenis = null
  }
}

/** Hold the page still while a scene plays. Returns its own release. */
export function lockScroll() {
  locks++
  document.documentElement.classList.add('is-held')
  lenis?.stop()
  let released = false
  return () => {
    if (released) return
    released = true
    if (--locks > 0) return
    document.documentElement.classList.remove('is-held')
    lenis?.start()
  }
}

export function scrollToChapter(id, { immediate = false } = {}) {
  const st = ScrollTrigger.getById(id)
  if (!st) return
  // Land a little inside the chapter, where its words are already on screen.
  const y = id === 'hero' ? 0 : st.start + (st.end - st.start) * (id === 'gallery' ? 0.02 : 0.12)
  if (lenis) {
    lenis.scrollTo(y, immediate ? { immediate: true, force: true } : { duration: 2.8, easing: (t) => 1 - (1 - t) ** 4 })
  } else window.scrollTo(0, y)
}
