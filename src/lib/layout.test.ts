import { expect, it } from 'vitest'
import { layoutEvents } from './layout'
it('shares the width between overlapping events only', () => {
  const out = layoutEvents([
    { id: 'a', start: '09:00', end: '10:00' },
    { id: 'b', start: '09:30', end: '10:30' },
    { id: 'c', start: '11:00', end: '12:00' },
  ])
  expect(out.a).toMatchObject({ top: 540, height: 60, col: 0, cols: 2 })
  expect(out.b).toMatchObject({ col: 1, cols: 2 })
  expect(out.c).toMatchObject({ col: 0, cols: 1 })
})
it('gives events with no end, or a bad end, a visible height', () => {
  const out = layoutEvents([{ id: 'a', start: '23:30', end: null }, { id: 'b', start: '08:00', end: '07:00' }])
  expect(out.a.top + out.a.height).toBeLessThanOrEqual(1440)
  expect(out.a.height).toBeGreaterThan(0)
  expect(out.b.height).toBe(60)
})
