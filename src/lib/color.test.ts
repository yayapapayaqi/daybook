import { expect, it } from 'vitest'
import { onAccent } from './color'
it('picks legible text for any accent', () => {
  expect(onAccent('#ffe14d')).toBe('#000000')
  expect(onAccent('#14213d')).toBe('#ffffff')
})
