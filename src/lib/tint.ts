/** A steady colour for any text, for songs that have no picture to take a colour from. */
export function hashTint(text: string) {
  let h = 0
  for (const ch of text.toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return hsl(h % 360, 0.55, 0.47)
}

export function hsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return `#${[f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
}

export function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

/**
 * The colour that stands out in a picture, given its pixels as RGBA bytes.
 * Colourful pixels count for more than grey ones, and the result is kept dark enough to carry white text.
 */
export function dominant(pixels: Uint8ClampedArray) {
  let r = 0, g = 0, b = 0, weight = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const [, s, l] = toHsl(pixels[i], pixels[i + 1], pixels[i + 2])
    const w = 0.05 + s * s * (1 - Math.abs(l - 0.5) * 1.6)
    r += pixels[i] * w; g += pixels[i + 1] * w; b += pixels[i + 2] * w; weight += w
  }
  if (!weight) return null
  const [h, s, l] = toHsl(r / weight, g / weight, b / weight)
  return hsl(h, Math.min(0.75, s * 1.15), Math.max(0.28, Math.min(0.5, l)))
}

/** Reads a colour from album art. Returns null when the picture can't be read, for example when its server doesn't allow it. */
export function tintFromImage(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    const done = setTimeout(() => resolve(null), 4000)
    img.onload = () => {
      clearTimeout(done)
      try {
        const c = document.createElement('canvas')
        c.width = c.height = 24
        const ctx = c.getContext('2d', { willReadFrequently: true })!
        ctx.drawImage(img, 0, 0, 24, 24)
        resolve(dominant(ctx.getImageData(0, 0, 24, 24).data))
      } catch { resolve(null) }
    }
    img.onerror = () => { clearTimeout(done); resolve(null) }
    img.src = url
  })
}
