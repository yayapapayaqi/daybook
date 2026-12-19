import { onAccent } from './color.ts'
import { fmt, today } from './dates.ts'
import type { Day, Recap } from './recap.ts'

const W = 1080
const H = 1350
const INK = '#f6efe4'
const PAPER = '#17130f'
const QUIET = '#a99d8d'

const fontsReady = () => Promise.all([
  document.fonts.load('600 96px Fraunces'), document.fonts.load('italic 400 40px Newsreader'), document.fonts.load('600 32px Hanken'),
]).catch(() => [])

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = w } else line = next
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    lines.length = maxLines
    let last = lines[maxLines - 1]
    while (ctx.measureText(`${last}…`).width > maxWidth && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '))
    lines[maxLines - 1] = `${last}…`
  }
  return lines
}

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function frame(ctx: CanvasRenderingContext2D, kicker: string) {
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = QUIET
  ctx.font = '600 28px Hanken, sans-serif'
  ctx.letterSpacing = '6px'
  ctx.fillText(kicker.toUpperCase(), 80, 110)
  ctx.letterSpacing = '0px'
  ctx.font = '400 28px Hanken, sans-serif'
  ctx.fillText('One song, one feeling, one line a day', 80, H - 80)
  ctx.font = 'italic 600 34px Fraunces, serif'
  ctx.fillStyle = INK
  ctx.textAlign = 'right'
  ctx.fillText('Daybook', W - 80, H - 80)
  ctx.textAlign = 'left'
}

/** Draws the mosaic for a week or a month: one square per day, in its colour. */
function mosaic(ctx: CanvasRenderingContext2D, days: Day[], x: number, y: number, width: number, now: string) {
  const cols = 7
  const gap = days.length > 7 ? 14 : 18
  const size = (width - gap * (cols - 1)) / cols
  // Months start on their own weekday, so pad the first row.
  const offset = days.length > 7 ? (new Date(`${days[0].date}T12:00`).getDay() + 6) % 7 : 0
  days.forEach((d, i) => {
    const n = i + offset
    const cx = x + (n % cols) * (size + gap)
    const cy = y + Math.floor(n / cols) * (size + gap)
    rounded(ctx, cx, cy, size, size, 14)
    if (d.colour) {
      ctx.fillStyle = d.colour
      ctx.fill()
      ctx.fillStyle = onAccent(d.colour)
    } else {
      ctx.strokeStyle = d.date > now ? '#2c261f' : '#4a4137'
      ctx.lineWidth = 3
      ctx.setLineDash(d.date > now ? [] : [8, 8])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = d.date > now ? '#3a332b' : QUIET
    }
    ctx.font = `600 ${Math.round(size * 0.24)}px Hanken, sans-serif`
    ctx.fillText(String(Number(d.date.slice(8))), cx + size * 0.12, cy + size * 0.32)
  })
  return y + Math.ceil((days.length + offset) / cols) * (size + gap) - gap
}

export async function recapCard(r: Recap, title: string, kicker: string) {
  await fontsReady()
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const ctx = c.getContext('2d')!
  frame(ctx, kicker)
  const now = today()
  ctx.fillStyle = INK
  ctx.font = '600 104px Fraunces, serif'
  ctx.fillText(title, 80, 230)
  ctx.fillStyle = QUIET
  ctx.font = '400 36px Hanken, sans-serif'
  ctx.fillText(`${r.remembered} of ${r.elapsed} ${r.elapsed === 1 ? 'day' : 'days'} kept${r.summary ? `, ${r.summary.phrase}` : ''}`, 80, 292)

  const week = r.days.length <= 7
  let y = mosaic(ctx, r.days, 80, week ? 360 : 350, W - 160, now) + 70

  if (r.feelings.length) {
    let x = 80
    ctx.font = '600 34px Hanken, sans-serif'
    for (const f of r.feelings.slice(0, 4)) {
      const label = f.count > 1 ? `${f.word} ×${f.count}` : f.word
      const w = ctx.measureText(label).width + 56
      if (x + w > W - 80) break
      rounded(ctx, x, y - 44, w, 64, 32)
      ctx.fillStyle = f.colour
      ctx.fill()
      ctx.fillStyle = onAccent(f.colour)
      ctx.fillText(label, x + 28, y)
      x += w + 16
    }
    y += 90
  }
  const top = r.songs.length ? r.songs.reduce((best, s) => {
    const n = r.songs.filter((t) => t.title === s.title && t.artist === s.artist).length
    return n > best.n ? { s, n } : best
  }, { s: r.songs[0], n: 0 }) : null
  if (top) {
    ctx.fillStyle = QUIET
    ctx.font = '600 26px Hanken, sans-serif'
    ctx.letterSpacing = '4px'
    ctx.fillText(top.n > 1 ? 'ON REPEAT' : 'SOUNDTRACK', 80, y)
    ctx.letterSpacing = '0px'
    ctx.fillStyle = INK
    ctx.font = '600 44px Fraunces, serif'
    const line = wrap(ctx, `${top.s.title}${top.s.artist ? ` — ${top.s.artist}` : ''}`, W - 160, 1)[0]
    ctx.fillText(line, 80, y + 58)
    y += 130
  }
  if (r.quote && y < H - 260) {
    ctx.fillStyle = INK
    ctx.font = 'italic 400 46px Newsreader, serif'
    const lines = wrap(ctx, `“${r.quote.line}”`, W - 160, Math.min(3, Math.floor((H - 200 - y) / 60)))
    lines.forEach((l, i) => ctx.fillText(l, 80, y + i * 60))
    ctx.fillStyle = QUIET
    ctx.font = '400 30px Hanken, sans-serif'
    ctx.fillText(fmt(r.quote.date, { weekday: 'long', day: 'numeric', month: 'long' }), 80, y + lines.length * 60 + 10)
  }
  return new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be made.'))), 'image/png'))
}

/** Opens the phone's share sheet where there is one; otherwise saves the picture. */
export async function shareImage(blob: Blob, name: string, text: string) {
  const file = new File([blob], name, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared' } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'saved'
}
