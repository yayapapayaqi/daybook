import type { Feel } from '../../shared/types.ts'

/** Rows run from energised (top) to calm (bottom); columns from unpleasant (left) to pleasant (right). */
export const FEEL_WORDS = [
  ['furious', 'panicked', 'wired', 'excited', 'elated'],
  ['stressed', 'anxious', 'restless', 'upbeat', 'joyful'],
  ['annoyed', 'uneasy', 'okay', 'good', 'happy'],
  ['sad', 'down', 'tired', 'content', 'grateful'],
  ['hopeless', 'drained', 'sleepy', 'relaxed', 'peaceful'],
] as const

export const feelAt = (x: number, y: number): Feel => ({ x, y, word: FEEL_WORDS[4 - y][x] })

// The four corners of the pad. Everything between is a blend of them.
const CORNERS = {
  hotBad: [214, 84, 62], // energised and unpleasant
  hotGood: [240, 178, 50], // energised and pleasant
  coolBad: [76, 116, 186], // calm and unpleasant
  coolGood: [74, 160, 120], // calm and pleasant
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`

/** The colour of a feeling: warm when energised, cool when calm, bright when pleasant. */
export function feelColour(f: Pick<Feel, 'x' | 'y'>) {
  const tx = f.x / 4
  const ty = f.y / 4
  const top = mix(CORNERS.hotBad, CORNERS.hotGood, tx)
  const bottom = mix(CORNERS.coolBad, CORNERS.coolGood, tx)
  return hex(mix(bottom, top, ty))
}

/** A word for where a set of feelings sits on average, for recaps. */
export function feelSummary(feels: Feel[]) {
  if (!feels.length) return null
  const x = feels.reduce((a, f) => a + f.x, 0) / feels.length
  const y = feels.reduce((a, f) => a + f.y, 0) / feels.length
  const side = x >= 2.5 ? 'mostly good' : x <= 1.5 ? 'heavy' : 'mixed'
  const pace = y >= 2.5 ? 'busy' : y <= 1.5 ? 'quiet' : 'steady'
  return { x, y, phrase: `${side}, ${pace}` }
}
