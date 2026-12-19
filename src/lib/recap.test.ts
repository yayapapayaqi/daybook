import { expect, it } from 'vitest'
import type { DataByKind, Kind, LocalRec } from '../../shared/types'
import { feelAt } from './feel'
import { buildRecap, daysBetween, firstLine } from './recap'

let n = 0
const rec = <K extends Kind>(kind: K, date: string, data: DataByKind[K], deleted: 0 | 1 = 0): LocalRec =>
  ({ id: `${kind}${n++}`, kind, date, data, updatedAt: 1, deleted, vv: { a: 1 }, by: 'a', dirty: 0 })

it('lists every day in the range, with gaps left as gaps', () => {
  const days = daysBetween([rec('note', '2026-12-02', { text: 'hello there' })], '2026-12-01', '2026-12-03')
  expect(days.map((d) => [d.date, d.remembered, d.words])).toEqual([['2026-12-01', false, 0], ['2026-12-02', true, 2], ['2026-12-03', false, 0]])
})

it('ignores deleted records, days outside the range and blank writing', () => {
  const days = daysBetween([
    rec('song', '2026-12-01', { title: 'A', artist: 'B', source: 'manual' }, 1),
    rec('note', '2026-11-30', { text: 'before' }),
    rec('note', '2026-12-01', { text: '   ' }),
  ], '2026-12-01', '2026-12-01')
  expect(days[0]).toMatchObject({ remembered: false, colour: null })
})

it('colours a day by its song, then by its feeling', () => {
  const days = daysBetween([
    rec('song', '2026-12-01', { title: 'A', artist: 'B', source: 'manual', tint: '#123456' }),
    rec('mood', '2026-12-01', { feel: feelAt(4, 4) }),
    rec('mood', '2026-12-02', { feel: feelAt(0, 0) }),
  ], '2026-12-01', '2026-12-02')
  expect(days[0].colour).toBe('#123456')
  expect(days[1].colour).toMatch(/^#[0-9a-f]{6}$/)
})

it('adds up a month, counting only the days that have passed', () => {
  const r = buildRecap([
    rec('song', '2026-12-01', { title: 'Pink Moon', artist: 'Nick Drake', source: 'manual' }),
    rec('song', '2026-12-02', { title: 'Northern Sky', artist: 'Nick Drake', source: 'manual' }),
    rec('mood', '2026-12-01', { feel: feelAt(3, 1) }),
    rec('mood', '2026-12-02', { feel: feelAt(4, 3) }),
    rec('mood', '2026-12-03', { feel: feelAt(3, 1) }),
    rec('note', '2026-12-02', { text: 'Saw the sea.\nThen went home.' }),
  ], '2026-12-01', '2026-12-31', '2026-12-05')
  expect(r).toMatchObject({ elapsed: 5, remembered: 3, words: 6 })
  expect(r.feelings[0]).toMatchObject({ word: 'content', count: 2 })
  expect(r.artists[0]).toEqual({ artist: 'Nick Drake', count: 2 })
  expect(r.best).toEqual({ date: '2026-12-02', word: 'joyful', line: 'Saw the sea.' })
  expect(r.quote).toEqual({ date: '2026-12-02', line: 'Saw the sea.' })
  expect(r.summary?.phrase).toBe('mostly good, steady')
})

it('handles an empty period', () => {
  const r = buildRecap([], '2026-12-07', '2026-12-13', '2026-12-19')
  expect(r).toMatchObject({ elapsed: 7, remembered: 0, best: null, quote: null, summary: null })
  expect(JSON.stringify(r)).not.toContain('NaN')
})

it('cuts long lines at a word', () => {
  const line = firstLine(`${'word '.repeat(60)}end`, 40)
  expect(line.length).toBeLessThanOrEqual(41)
  expect(line.endsWith('word…')).toBe(true)
})
