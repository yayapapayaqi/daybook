import { describe, expect, it } from 'vitest'
import { addDays, addMonths, fromKey, monthGrid, periodKey, periodStart, shiftPeriod, toKey, weekDays, weekKey } from './dates'

describe('dates', () => {
  it('uses the local calendar day right up to midnight', () => {
    expect(toKey(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31')
    expect(toKey(new Date(2027, 0, 1, 0, 0, 1))).toBe('2027-01-01')
  })
  it('steps over year ends, leap days and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    let d = '2026-01-01'
    for (let i = 0; i < 365; i++) d = addDays(d, 1)
    expect(d).toBe('2027-01-01')
  })
  it('keeps month steps inside the target month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28')
  })
  it('starts weeks on Monday', () => {
    expect(weekDays('2026-12-20')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
  })
  it('names ISO weeks across years', () => {
    expect(weekKey('2027-01-01')).toBe('2026-W53')
    expect(weekKey('2027-01-04')).toBe('2027-W01')
  })
  it('builds whole-week month grids that cover the month', () => {
    for (let m = 0; m < 24; m++) {
      const first = addMonths('2026-01-01', m)
      const g = monthGrid(first)
      expect(g.length % 7).toBe(0)
      expect(fromKey(g[0]).getDay()).toBe(1)
      expect(g).toContain(first)
      expect(g).toContain(addDays(addMonths(first, 1), -1))
    }
  })
  it('moves between goal periods', () => {
    expect(shiftPeriod('week', '2026-W53', 1)).toBe('2027-W01')
    expect(shiftPeriod('month', '2026-12', 1)).toBe('2027-01')
    expect(shiftPeriod('year', '2026', -1)).toBe('2025')
    expect(periodKey('month', '2026-12-19')).toBe('2026-12')
    expect(periodStart('week', '2026-W53')).toBe('2026-12-28')
  })
})
