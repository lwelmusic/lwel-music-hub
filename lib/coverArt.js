// Automatic cover art for songs that have no cover picture.
// Fixed layout on every cover (so the catalogue reads as one series):
//   circular artist photo with a white ring and soft glow, a logo seal, the song title and artist name
//   on a dark band in the lower third, and a sound-bar strip along the bottom.
// The background scene changes with the song: a flat vector motif when the title or description
// makes the meaning clear, and abstract glowing graphics when it does not.

const PALETTES = {
  sunset: { sky: ['#2b1055', '#c0392b', '#ff8c42'], accent: '#ffd9a8', glow: '#ff7a59', ground: '#1a0b17' },
  storm:  { sky: ['#080b16', '#1d2842', '#3b4a6b'], accent: '#a9bcff', glow: '#5b7cff', ground: '#060810' },
  gold:   { sky: ['#1a1203', '#6b4a0b', '#e0a928'], accent: '#ffe39a', glow: '#ffc933', ground: '#120d03' },
  neon:   { sky: ['#0a0224', '#3a0ca3', '#f72585'], accent: '#7be0ff', glow: '#f72585', ground: '#07011a' },
  faith:  { sky: ['#0a1030', '#30307a', '#7b5cd6'], accent: '#ffeab0', glow: '#a78bfa', ground: '#080a1e' },
  calm:   { sky: ['#06222f', '#0f5c6e', '#43b0b8'], accent: '#d0f8f3', glow: '#2dd4bf', ground: '#04161d' }
}

const MOODS = [
  ['storm', /storm|trouble|trial|pain|struggle|cry|tears|fear|darkness|valley|suffer|sorrow/],
  ['gold', /\bking\b|royal|crown|throne|majesty|glory|victory|triumph|conquer/],
  ['neon', /dance|party|celebrate|jubilee|rejoice|clap|joyful|joy\b/],
  ['calm', /peace|rest\b|calm|sabbath|quiet|still\b|gentle|river|water|shepherd/],
  ['sunset', /love|hope|morning|sunrise|dawn|new day|tomorrow|promise|home\b|heaven|coming|return|soon/],
  ['faith', /jesus|lord|god\b|christ|cross|grace|mercy|holy|hallelujah|amen|sav[io]ur|worship|praise|faith|pray|spirit|bless/]
]

const MOTIFS = [
  ['cross', /cross|calvary|jesus|christ|sav[io]ur|lamb|redeem|blood|resurrect|risen/],
  ['crown', /\bking\b|royal|crown|throne|majesty|victory|triumph/],
  ['hearts', /love|heart|kind|beloved|care\b/],
  ['waves', /\bsea\b|wave|storm|river|water|ocean|trouble|struggle|trial|deep\b|boat/],
  ['sunrise', /morning|sunrise|dawn|hope|new day|rise\b|shine|light|glory|heaven|coming/],
  ['night', /night|star|peace|rest\b|sabbath|quiet|still\b|moon|sleep/]
]

const PX = 1500, PY = 1280, PR = 725 // the artist photo circle (3000 px design grid)

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
function rng(seed) {
  let a = seed
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}
const outside = (x, y, pad = 120) => Math.hypot(x - PX, y - PY) > PR + pad
const load = (src) => new Promise((res) => {
  if (!src) return res(null)
  const i = new Image()
  i.crossOrigin = 'anonymous'
  i.onload = () => res(i)
  i.onerror = () => res(null)
  i.src = src
})

function orb(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(color, alpha)); g.addColorStop(1, rgba(color, 0))
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
}
function rays(ctx, cx, cy, n, len, color, alpha, offset = 0) {
  ctx.fillStyle = rgba(color, alpha)
  for (let i = 0; i < n; i += 2) {
    const a0 = offset + (i / n) * Math.PI * 2, a1 = offset + ((i + 1) / n) * Math.PI * 2
    ctx.beginPath(); ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(a0) * len, cy + Math.sin(a0) * len)
    ctx.lineTo(cx + Math.cos(a1) * len, cy + Math.sin(a1) * len)
    ctx.closePath(); ctx.fill()
  }
}
function heart(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.3)
  ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3)
  ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s)
  ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3)
  ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3)
  ctx.fill()
}
function crown(ctx, x, y, w, h) {
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + h * 0.35); ctx.lineTo(x + w * 0.2, y + h * 0.6)
  ctx.lineTo(x + w * 0.5, y); ctx.lineTo(x + w * 0.8, y + h * 0.6); ctx.lineTo(x + w, y + h * 0.35); ctx.lineTo(x + w, y + h)
  ctx.closePath(); ctx.fill()
}
function wave(ctx, y0, amp, wl, phase) {
  ctx.beginPath(); ctx.moveTo(0, 3000)
  for (let x = 0; x <= 3000; x += 24) ctx.lineTo(x, y0 + Math.sin((x / wl) * Math.PI * 2 + phase) * amp)
  ctx.lineTo(3000, 3000); ctx.closePath(); ctx.fill()
}

function drawScene(ctx, motif, pal, rand) {
  // soft glows and sparkles for every cover
  orb(ctx, 300, 300, 900, pal.glow, 0.28); orb(ctx, 2750, 500, 800, pal.accent, 0.16); orb(ctx, 1500, 1300, 1500, pal.glow, 0.16)
  for (let i = 0; i < 90; i++) {
    const x = rand() * 3000, y = rand() * 2100
    if (!outside(x, y, 60)) continue
    ctx.fillStyle = rgba(pal.accent, 0.2 + rand() * 0.5); ctx.beginPath(); ctx.arc(x, y, 4 + rand() * 12, 0, Math.PI * 2); ctx.fill()
  }
  if (motif === 'cross') {
    rays(ctx, PX, PY, 28, 3200, pal.accent, 0.1)
    ctx.fillStyle = 'rgba(0,0,0,0.6)'
    ctx.fillRect(412, 1480, 76, 560); ctx.fillRect(330, 1580, 240, 70) // a cross on the hill, left side
    orb(ctx, 450, 1560, 420, pal.accent, 0.22)
  } else if (motif === 'sunrise') {
    const g = ctx.createRadialGradient(2480, 2120, 0, 2480, 2120, 520)
    g.addColorStop(0, rgba('#fff3c4', 0.95)); g.addColorStop(0.55, rgba(pal.accent, 0.7)); g.addColorStop(1, rgba(pal.glow, 0))
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(2480, 2120, 520, 0, Math.PI * 2); ctx.fill()
    rays(ctx, 2480, 2120, 24, 2600, pal.accent, 0.1, -Math.PI)
  } else if (motif === 'waves') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (const [x, y, r] of [[260, 280, 220], [520, 330, 180], [2700, 380, 230], [2450, 300, 170]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() }
    ctx.fillStyle = rgba(pal.glow, 0.28); wave(ctx, 2080, 60, 900, 0)
    ctx.fillStyle = rgba(pal.accent, 0.22); wave(ctx, 2150, 50, 700, 2)
  } else if (motif === 'hearts') {
    for (let i = 0; i < 12; i++) {
      const left = i % 2 === 0
      const x = left ? 120 + rand() * 480 : 2400 + rand() * 480, y = 250 + rand() * 1500
      ctx.fillStyle = rgba(i % 3 === 0 ? pal.accent : pal.glow, 0.35 + rand() * 0.4); heart(ctx, x, y, 90 + rand() * 170)
    }
  } else if (motif === 'crown') {
    ctx.fillStyle = rgba(pal.accent, 0.85); crown(ctx, 260, 260, 480, 330)
    ctx.fillStyle = rgba(pal.accent, 0.5); crown(ctx, 2300, 520, 360, 250)
    rays(ctx, PX, PY, 24, 3200, pal.accent, 0.09, 0.1)
  } else if (motif === 'night') {
    ctx.save(); ctx.beginPath(); ctx.arc(2560, 420, 230, 0, Math.PI * 2); ctx.clip()
    ctx.fillStyle = rgba(pal.accent, 0.95); ctx.beginPath(); ctx.rect(2300, 180, 520, 520); ctx.arc(2650, 380, 200, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore()
    for (let i = 0; i < 70; i++) { const x = rand() * 3000, y = rand() * 1900; if (!outside(x, y, 40)) continue; ctx.fillStyle = rgba('#ffffff', 0.35 + rand() * 0.5); ctx.beginPath(); ctx.arc(x, y, 3 + rand() * 8, 0, Math.PI * 2); ctx.fill() }
  } else {
    // meaning unclear: abstract glowing orbs, light rays and flowing waves
    orb(ctx, 2600, 1500, 650, pal.accent, 0.3); orb(ctx, 380, 1700, 560, pal.glow, 0.34); orb(ctx, 2300, 220, 420, pal.glow, 0.3)
    rays(ctx, 0, 0, 30, 3600, pal.accent, 0.07, 0.2)
    ctx.fillStyle = rgba(pal.glow, 0.22); wave(ctx, 2090, 70, 1000, 1)
    ctx.fillStyle = rgba(pal.accent, 0.16); wave(ctx, 2160, 55, 760, 3)
  }
}

function fitLine(ctx, text, maxW, from, to) {
  for (let fs = from; fs >= to; fs -= 6) { ctx.font = `800 ${fs}px "Segoe UI", Roboto, Arial, sans-serif`; if (ctx.measureText(text).width <= maxW) return fs }
  return to
}
function spaced(ctx, text, cx, y, spacing) {
  const chars = [...text]
  const widths = chars.map((c) => ctx.measureText(c).width)
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1)
  let x = cx - total / 2
  ctx.textAlign = 'left'
  chars.forEach((c, i) => { ctx.fillText(c, x, y); x += widths[i] + spacing })
  ctx.textAlign = 'center'
}

async function render({ title, artist, photo, logo, text, size, type, quality, seal }) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const k = size / 3000
  ctx.scale(k, k)
  const rand = rng(hash(title + '|' + artist))
  let pal = null
  for (const [name, re] of MOODS) if (re.test(text)) { pal = PALETTES[name]; break }
  if (!pal) { const keys = Object.keys(PALETTES); pal = PALETTES[keys[Math.floor(rand() * keys.length)]] }
  const motif = (MOTIFS.find(([, re]) => re.test(text)) || ['abstract'])[0]

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, 3000)
  sky.addColorStop(0, pal.sky[0]); sky.addColorStop(0.55, pal.sky[1]); sky.addColorStop(1, pal.sky[2])
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 3000, 3000)
  drawScene(ctx, motif, pal, rand)

  // dark hill and ground band across the lower third
  ctx.fillStyle = rgba(pal.ground, 0.96)
  ctx.beginPath(); ctx.moveTo(0, 2180)
  ctx.bezierCurveTo(500, 2040, 1000, 2260, 1600, 2160); ctx.bezierCurveTo(2100, 2080, 2500, 2240, 3000, 2120)
  ctx.lineTo(3000, 3000); ctx.lineTo(0, 3000); ctx.closePath(); ctx.fill()

  // photo: white ring, soft coloured glow, circular crop
  ctx.save()
  ctx.shadowColor = pal.glow; ctx.shadowBlur = 170 * k
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(PX, PY, PR + 42, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.arc(PX, PY, PR, 0, Math.PI * 2); ctx.clip()
  if (photo) {
    const iw = photo.naturalWidth || photo.width, ih = photo.naturalHeight || photo.height
    const side = Math.min(iw, ih)
    ctx.drawImage(photo, (iw - side) / 2, (ih - side) * 0.25, side, side, PX - PR, PY - PR, PR * 2, PR * 2)
  } else {
    const g = ctx.createLinearGradient(PX - PR, PY - PR, PX + PR, PY + PR)
    g.addColorStop(0, pal.glow); g.addColorStop(1, pal.sky[0])
    ctx.fillStyle = g; ctx.fillRect(PX - PR, PY - PR, PR * 2, PR * 2)
    ctx.fillStyle = '#ffffff'; ctx.font = '800 640px "Segoe UI", Roboto, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText((artist || title || '?').trim().charAt(0).toUpperCase(), PX, PY + 20)
  }
  ctx.restore()

  // logo seal on the lower-right edge of the photo
  if (seal && logo) {
    const sx = PX + PR * 0.74, sy = PY + PR * 0.74
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 50 * k; ctx.shadowOffsetY = 12 * k
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy, 280, 0, Math.PI * 2); ctx.fill(); ctx.restore()
    ctx.strokeStyle = pal.glow; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(sx, sy, 270, 0, Math.PI * 2); ctx.stroke()
    ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, 250, 0, Math.PI * 2); ctx.clip()
    const iw = logo.naturalWidth || logo.width, ih = logo.naturalHeight || logo.height, side = Math.min(iw, ih)
    ctx.drawImage(logo, (iw - side) / 2, (ih - side) / 2, side, side, sx - 250, sy - 250, 500, 500)
    ctx.restore()
  }

  // title (one line if it fits, otherwise two), then the artist name
  const T = (title || 'Untitled').trim().toUpperCase()
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 36 * k; ctx.shadowOffsetY = 10 * k
  ctx.fillStyle = '#ffffff'
  let fs = fitLine(ctx, T, 2300, 230, 150), lines = [T]
  if (ctx.measureText(T).width > 2300) {
    const words = T.split(/\s+/)
    if (words.length > 1) {
      let best = 1, diff = Infinity
      for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (d < diff) { diff = d; best = i } }
      lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')]
      fs = Math.min(fitLine(ctx, lines[0], 2300, 200, 90), fitLine(ctx, lines[1], 2300, 200, 90))
    } else fs = fitLine(ctx, T, 2300, 150, 70)
  }
  ctx.font = `800 ${fs}px "Segoe UI", Roboto, Arial, sans-serif`
  const y1 = lines.length === 1 ? 2450 : 2360
  lines.forEach((ln, i) => ctx.fillText(ln, PX, y1 + i * fs * 1.1))
  const lastY = y1 + (lines.length - 1) * fs * 1.1
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
  let afs = 88; ctx.font = `600 ${afs}px "Segoe UI", Roboto, Arial, sans-serif`
  const A = (artist || '').trim().toUpperCase()
  while (afs > 48 && ctx.measureText(A).width + 26 * Math.max(A.length - 1, 0) > 2200) { afs -= 4; ctx.font = `600 ${afs}px "Segoe UI", Roboto, Arial, sans-serif` }
  ctx.fillStyle = pal.accent
  if (A) spaced(ctx, A, PX, lastY + 130, 26)

  // sound-bar strip along the bottom
  const n = 44, bw = 36, gap = 22, x0 = PX - (n * (bw + gap) - gap) / 2
  for (let i = 0; i < n; i++) {
    const h = 30 + rand() * 110
    ctx.fillStyle = rgba(i % 3 === 0 ? pal.accent : pal.glow, 0.75)
    ctx.fillRect(x0 + i * (bw + gap), 2940 - h, bw, h)
  }

  return new Promise((resolve, reject) => {
    try { canvas.toBlob((b) => resolve(b), type, quality) } catch (e) { reject(e) }
  })
}

// Makes a square cover. Returns an image Blob. Size 1200 is used for the site; 3000 for downloads.
export async function generateCover({ title, artist, photoUrl, logoUrl = '/logo.jpg', meaning = '', size = 1200, type = 'image/jpeg', quality = 0.88, seal = true }) {
  const [photo, logo] = await Promise.all([load(photoUrl), seal ? load(logoUrl) : Promise.resolve(null)])
  const text = `${title || ''} ${meaning || ''}`.toLowerCase()
  const args = { title: title || '', artist: artist || '', logo, text, size, type, quality, seal }
  try {
    return await render({ ...args, photo })
  } catch (e) {
    return await render({ ...args, photo: null }) // if the browser refuses the photo, still make a cover
  }
}
