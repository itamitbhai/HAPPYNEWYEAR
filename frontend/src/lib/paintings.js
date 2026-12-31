/**
 * Six small paintings that hold the frames until real photos arrive.
 * Drawn once on a canvas, so there is nothing to download.
 */
const S = 900

const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}
const fill = (c, stops, x0 = 0, y0 = 0, x1 = 0, y1 = S) => {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  stops.forEach(([at, color]) => g.addColorStop(at, color))
  c.fillStyle = g
}
const glow = (c, x, y, r, color, alpha = 1) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.globalAlpha = alpha
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.restore()
}
const dot = (c, x, y, r, color) => {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}
const stars = (c, rnd, n, maxY) => {
  for (let i = 0; i < n; i++) dot(c, rnd() * S, rnd() * maxY, 0.6 + rnd() * 1.7, `rgba(255,240,230,${0.25 + rnd() * 0.7})`)
}
const ridge = (c, rnd, base, height, color) => {
  const a = rnd() * 9
  const b = rnd() * 9
  c.fillStyle = color
  c.beginPath()
  c.moveTo(0, S)
  for (let x = 0; x <= S; x += 6) {
    const t = x / S
    c.lineTo(x, base - height * (0.55 * Math.sin(t * 5 + a) + 0.3 * Math.sin(t * 11 + b) + 0.12 * Math.sin(t * 27 + a)))
  }
  c.lineTo(S, S)
  c.fill()
}

const scenes = {
  moonrise(c, rnd) {
    fill(c, [[0, '#1b0f33'], [0.45, '#5b3266'], [0.75, '#c77f94'], [1, '#f2c4a4']])
    c.fillRect(0, 0, S, S)
    stars(c, rnd, 150, 420)
    glow(c, 580, 330, 380, 'rgba(255,214,180,.55)')
    dot(c, 580, 330, 88, '#fff0da')
    ridge(c, rnd, 610, 70, '#8a4f74')
    ridge(c, rnd, 690, 60, '#54305a')
    ridge(c, rnd, 780, 55, '#241437')
    // two small figures sharing the view
    c.fillStyle = '#140a22'
    for (const x of [300, 338]) {
      dot(c, x, 716, 11, '#140a22')
      c.beginPath()
      c.roundRect(x - 11, 727, 22, 52, 10)
      c.fill()
    }
  },
  lights(c, rnd) {
    fill(c, [[0, '#160a24'], [0.6, '#43224d'], [1, '#7a3f5c']])
    c.fillRect(0, 0, S, S)
    for (let i = 0; i < 34; i++) glow(c, rnd() * S, 420 + rnd() * 420, 30 + rnd() * 70, ['rgba(255,190,140,.35)', 'rgba(238,160,190,.3)', 'rgba(190,160,240,.28)'][i % 3])
    for (let r = 0; r < 4; r++) {
      const y = 110 + r * 120
      const sag = 70 + rnd() * 60
      const tilt = (rnd() - 0.5) * 120
      const at = (t) => [t * S, y + tilt * (t - 0.5) + sag * 4 * t * (1 - t)]
      c.strokeStyle = 'rgba(20,8,26,.8)'
      c.lineWidth = 2.5
      c.beginPath()
      for (let t = 0; t <= 1.001; t += 0.02) c.lineTo(...at(t))
      c.stroke()
      for (let i = 0; i < 11; i++) {
        const [x, by] = at((i + 0.5) / 11)
        glow(c, x, by + 13, 62, 'rgba(255,196,120,.75)')
        dot(c, x, by + 13, 9, '#fff1cf')
      }
    }
  },
  paperplane(c, rnd) {
    fill(c, [[0, '#6f5a9c'], [0.5, '#c99cc0'], [1, '#fbdcc4']])
    c.fillRect(0, 0, S, S)
    glow(c, 170, 690, 460, 'rgba(255,200,160,.22)')
    for (let i = 0; i < 9; i++) {
      const cx = rnd() * S
      const cy = 560 + rnd() * 320
      for (let j = 0; j < 16; j++) glow(c, cx + (rnd() - 0.5) * 340, cy + (rnd() - 0.5) * 80, 50 + rnd() * 80, 'rgba(255,226,226,.045)')
    }
    c.setLineDash([4, 18])
    c.lineCap = 'round'
    c.lineWidth = 5
    c.strokeStyle = 'rgba(255,248,240,.85)'
    c.beginPath()
    c.moveTo(60, 640)
    c.bezierCurveTo(250, 700, 330, 520, 250, 450)
    c.bezierCurveTo(180, 390, 130, 520, 260, 540)
    c.bezierCurveTo(390, 556, 480, 450, 560, 372)
    c.stroke()
    c.setLineDash([])
    const tri = (color, ...p) => {
      c.fillStyle = color
      c.beginPath()
      p.forEach(([x, y]) => c.lineTo(x, y))
      c.fill()
    }
    tri('#fffaf4', [770, 215], [545, 320], [622, 356])
    tri('#dcc4dc', [770, 215], [622, 356], [628, 430])
    tri('#f3e2ea', [770, 215], [655, 372], [728, 412])
  },
  sea(c, rnd) {
    fill(c, [[0, '#130b2b'], [0.5, '#4b2f6b'], [0.56, '#b97f9e'], [0.561, '#3b2558'], [1, '#0f0822']])
    c.fillRect(0, 0, S, S)
    stars(c, rnd, 220, 430)
    glow(c, 450, 330, 330, 'rgba(255,226,200,.55)')
    dot(c, 450, 330, 66, '#fff3e2')
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 320; i++) {
      const y = 510 + (i / 320) * 390
      const spread = 24 + (i / 320) * 190
      const w = 10 + rnd() * 60
      c.fillStyle = `rgba(255,${200 + rnd() * 40},190,${0.05 + rnd() * 0.24})`
      c.fillRect(450 + (rnd() + rnd() - 1) * spread - w / 2, y, w, 1.6 + (i / 320) * 2.4)
    }
    c.restore()
    // a small boat with its lamp lit
    c.fillStyle = '#0d0619'
    c.beginPath()
    c.moveTo(196, 566)
    c.quadraticCurveTo(250, 604, 304, 566)
    c.fill()
    c.fillRect(248, 486, 4, 82)
    c.beginPath()
    c.moveTo(254, 490)
    c.lineTo(254, 556)
    c.lineTo(296, 556)
    c.fill()
    glow(c, 226, 558, 60, 'rgba(255,190,110,.9)')
  },
  rain(c, rnd) {
    fill(c, [[0, '#1a1030'], [0.6, '#3a2148'], [1, '#20102c']])
    c.fillRect(0, 0, S, S)
    for (let i = 0; i < 46; i++) {
      const x = rnd() * S
      const y = 240 + rnd() * 600
      const r = 24 + rnd() * 56
      const color = ['255,184,120', '244,150,180', '190,160,246', '255,226,180'][i % 4]
      c.fillStyle = `rgba(${color},${0.1 + rnd() * 0.2})`
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fill()
      c.strokeStyle = `rgba(${color},.22)`
      c.lineWidth = 2
      c.stroke()
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * S
      const y = rnd() * S
      const r = 1.5 + rnd() ** 3 * 10
      dot(c, x, y, r, 'rgba(240,226,255,.18)')
      dot(c, x - r * 0.3, y - r * 0.35, r * 0.34, 'rgba(255,255,255,.75)')
      if (rnd() > 0.9) {
        fill(c, [[0, 'rgba(240,226,255,0)'], [1, 'rgba(240,226,255,.2)']], 0, y - 150, 0, y)
        c.fillRect(x - r * 0.5, y - 150, r, 150)
      }
    }
    // a heart someone drew on the glass
    c.strokeStyle = 'rgba(255,238,240,.62)'
    c.lineWidth = 15
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(452, 560)
    c.bezierCurveTo(290, 450, 330, 310, 455, 402)
    c.bezierCurveTo(560, 300, 640, 440, 446, 566)
    c.stroke()
  },
  meadow(c, rnd) {
    fill(c, [[0, '#0f0a26'], [0.55, '#3d2a63'], [0.8, '#8d5c86'], [1, '#2a1838']])
    c.fillRect(0, 0, S, S)
    stars(c, rnd, 260, 560)
    ridge(c, rnd, 700, 26, '#1d1130')
    c.strokeStyle = '#140b22'
    c.lineCap = 'round'
    const branch = (x, y, angle, length, width) => {
      if (length < 12) {
        glow(c, x, y, 46, 'rgba(244,166,190,.34)')
        dot(c, x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 14, 3 + rnd() * 5, ['#f6b9c9', '#e9a2bb', '#ffe0d6'][Math.floor(rnd() * 3)])
        return
      }
      const nx = x + Math.cos(angle) * length
      const ny = y + Math.sin(angle) * length
      c.lineWidth = width
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(nx, ny)
      c.stroke()
      const n = rnd() > 0.6 ? 3 : 2
      for (let i = 0; i < n; i++) branch(nx, ny, angle + (i - (n - 1) / 2) * 0.62 + (rnd() - 0.5) * 0.34, length * (0.68 + rnd() * 0.13), width * 0.66)
    }
    branch(450, 730, -Math.PI / 2, 122, 22)
    ridge(c, rnd, 800, 20, '#0e0719')
    for (let i = 0; i < 40; i++) {
      const x = rnd() * S
      const y = 560 + rnd() * 310
      glow(c, x, y, 26, 'rgba(255,216,140,.8)')
      dot(c, x, y, 2.4, '#fff6d8')
    }
  },
}

const cache = new Map()
export function painting(name) {
  if (!cache.has(name)) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = S
    const seed = [...name].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7) % 2147483646
    ;(scenes[name] || scenes.moonrise)(canvas.getContext('2d'), seeded(seed + 1))
    cache.set(name, canvas)
  }
  return cache.get(name)
}
