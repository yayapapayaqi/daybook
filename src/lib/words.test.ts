import { expect, it } from 'vitest'
import { countWords } from './words'
it('counts words', () => {
  expect(countWords('')).toBe(0)
  expect(countWords('  \n ')).toBe(0)
  expect(countWords("Today wasn't bad, actually.")).toBe(4)
})
it('counts languages without spaces', () => {
  expect(countWords('今天天气很好')).toBeGreaterThan(1)
})
