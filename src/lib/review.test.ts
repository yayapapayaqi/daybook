import { expect, it } from 'vitest'
import type { DataByKind, Kind, LocalRec } from '../../shared/types'
import { buildReview } from './review'

let n = 0
const rec = <K extends Kind>(kind: K, date: string, data: DataByKind[K]): LocalRec =>
  ({ id: `${kind}${n++}`, kind, date, data, updatedAt: 1, deleted: 0, vv: { a: 1 }, by: 'a', dirty: 0 })

it('marks an empty year as empty', () => {
  const r = buildReview([rec('note', '2025-03-01', { text: 'another year' }), rec('note', '2026-03-01', { text: '  ' })], 2026)
  expect(r.empty).toBe(true)
  expect(JSON.stringify(r)).not.toContain('NaN')
})
it('adds up words, streaks and songs', () => {
  const r = buildReview([
    rec('note', '2026-02-27', { text: 'one two three' }),
    rec('note', '2026-02-28', { text: 'one two' }),
    rec('note', '2026-03-01', { text: 'one' }),
    rec('note', '2026-06-01', { text: 'one' }),
    rec('song', '2026-02-27', { title: 'Pink Moon', artist: 'Nick Drake', source: 'manual' }),
    rec('song', '2026-02-28', { title: 'pink moon ', artist: 'nick drake', source: 'manual', art: 'x.jpg' }),
    rec('song', '2026-03-01', { title: 'Other', artist: 'Someone', source: 'manual' }),
  ], 2026)
  expect(r).toMatchObject({ empty: false, daysWritten: 4, words: 7, streak: 3, longest: { date: '2026-02-27', words: 3 } })
  expect(r.topSongs[0]).toMatchObject({ title: 'Pink Moon', count: 2, art: 'x.jpg' })
  expect(r.wordsByMonth[1]).toBe(5)
})
it('averages mood by day, month and year, and leaves gaps as gaps', () => {
  const r = buildReview([
    rec('mood', '2026-01-01', { joy: 5, fear: 1 }),
    rec('mood', '2026-01-02', { joy: 2 }),
    rec('mood', '2026-04-02', { joy: 2 }),
  ], 2026)
  expect(r.moodYear.joy).toBe(3)
  expect(r.moodYear.anger).toBeNull()
  expect(r.moodByMonth[0].joy).toBe(3.5)
  expect(r.moodByMonth[1].joy).toBeNull()
  expect(r.moodByDay['2026-01-01']).toEqual({ joy: 5, fear: 1 })
})
