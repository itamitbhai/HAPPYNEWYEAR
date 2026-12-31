import { memories } from '../data/memories'
import { painting } from './paintings'

// Everything dropped into src/assets/photos/ is found here automatically.
const files = import.meta.glob('../assets/photos/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const byName = {}
for (const [path, url] of Object.entries(files)) {
  const file = path.split('/').pop()
  byName[file.toLowerCase()] = url
  byName[file.replace(/\.[^.]+$/, '').toLowerCase()] = url
}

const urls = new Map()
/** URL for an <img>: the real photo if there is one, otherwise the painting. */
export function photoUrl(memory) {
  const real = byName[memory.photo?.toLowerCase()]
  if (real) return real
  if (!urls.has(memory.art)) urls.set(memory.art, painting(memory.art).toDataURL('image/jpeg', 0.9))
  return urls.get(memory.art)
}

const focusOf = (memory) => (memory.focus || '50% 50%').split(/\s+/).map((v) => parseFloat(v) / 100)

/** Something drawable, already scaled down so phone photos don't choke the GPU. */
async function drawable(memory) {
  const url = byName[memory.photo?.toLowerCase()]
  if (!url) return painting(memory.art)
  try {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return image
  } catch {
    return painting(memory.art)
  }
}

export const CARD = { w: 760, h: 940, pad: 46, photo: 668 }

function wrap(c, text, width) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const attempt = `${lines.at(-1)} ${word}`.trim()
    if (c.measureText(attempt).width > width && lines.at(-1)) lines.push(word)
    else lines[lines.length - 1] = attempt
  }
  return lines
}

/** The narrowest wrap with the same number of lines, so no word is left alone. */
function balance(c, text, width) {
  const best = wrap(c, text, width)
  for (let w = width - 20; w > width * 0.45; w -= 20) {
    const next = wrap(c, text, w)
    if (next.length > best.length) break
    best.splice(0, best.length, ...next)
  }
  return best
}

/** Paint a whole Polaroid (paper, photo, handwriting) onto one canvas. */
export async function drawPolaroid(memory) {
  const { w, h, pad, photo } = CARD
  const [source] = await Promise.all([drawable(memory), document.fonts.load('60px "La Belle Aurore"')])
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d')

  const paper = c.createLinearGradient(0, 0, w, h)
  paper.addColorStop(0, '#fffaf3')
  paper.addColorStop(1, '#f1e6dc')
  c.fillStyle = paper
  c.fillRect(0, 0, w, h)

  const sw = source.naturalWidth || source.width
  const sh = source.naturalHeight || source.height
  const side = Math.min(sw, sh)
  const [fx, fy] = focusOf(memory)
  c.imageSmoothingQuality = 'high'
  c.drawImage(source, (sw - side) * fx, (sh - side) * fy, side, side, pad, pad, photo, photo)
  // the faint inner shadow where the print sits in its frame
  c.strokeStyle = 'rgba(40,16,40,.28)'
  c.lineWidth = 3
  c.strokeRect(pad + 1, pad + 1, photo - 2, photo - 2)

  c.fillStyle = '#3a1c3a'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  let size = 58
  let lines
  do {
    c.font = `${size}px "La Belle Aurore"`
    lines = balance(c, memory.caption, photo - 6)
  } while (lines.length > 3 && --size > 24)
  if (lines.length === 3) c.font = `${(size = Math.min(size, 51))}px "La Belle Aurore"`
  const middle = pad + photo + (h - pad - photo) / 2 + 4
  const leading = size * 1.12
  c.save()
  c.translate(w / 2, middle)
  c.rotate(-0.012)
  lines.forEach((line, i) => c.fillText(line, 0, (i - (lines.length - 1) / 2) * leading))
  c.restore()
  return canvas
}
