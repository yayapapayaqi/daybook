import { expect, it } from 'vitest'
import { dominant, hashTint } from './tint'
import { FEEL_WORDS, feelAt, feelColour, feelSummary } from './feel'
import { addDays } from './dates'
import { PROMPTS, promptFor } from './prompts'

it('names every place on the pad, with no word used twice', () => {
  const words = FEEL_WORDS.flat()
  expect(words).toHaveLength(25)
  expect(new Set(words).size).toBe(25)
  expect(feelAt(4, 4).word).toBe('elated')
  expect(feelAt(0, 0).word).toBe('hopeless')
})

it('gives energised feelings warm colours and calm ones cool colours', () => {
  const red = (h: string) => parseInt(h.slice(1, 3), 16)
  const blue = (h: string) => parseInt(h.slice(5, 7), 16)
  expect(red(feelColour({ x: 0, y: 4 }))).toBeGreaterThan(red(feelColour({ x: 0, y: 0 })))
  expect(blue(feelColour({ x: 0, y: 0 }))).toBeGreaterThan(blue(feelColour({ x: 0, y: 4 })))
})

it('sums up a set of feelings in plain words', () => {
  expect(feelSummary([])).toBeNull()
  expect(feelSummary([feelAt(0, 0), feelAt(1, 1)])?.phrase).toBe('heavy, quiet')
})

it('gives the same colour to the same song every time', () => {
  expect(hashTint('Pink Moon')).toBe(hashTint('pink moon'))
  expect(hashTint('Pink Moon')).toMatch(/^#[0-9a-f]{6}$/)
})

it('finds the colourful part of a picture and keeps it dark enough for white text', () => {
  // Mostly grey, with a quarter strongly red.
  const px = new Uint8ClampedArray(16 * 4)
  for (let i = 0; i < 16; i++) px.set(i < 4 ? [220, 30, 30, 255] : [128, 128, 128, 255], i * 4)
  const c = dominant(px)!
  expect(parseInt(c.slice(1, 3), 16)).toBeGreaterThan(parseInt(c.slice(3, 5), 16) + 60)
  expect(dominant(new Uint8ClampedArray(8))).toBeNull()
})

it('asks every question before repeating one', () => {
  const seen = new Set<string>()
  for (let i = 0, d = '2026-12-01'; i < PROMPTS.length; i++, d = addDays(d, 1)) seen.add(promptFor(d))
  expect(seen.size).toBe(PROMPTS.length)
})
