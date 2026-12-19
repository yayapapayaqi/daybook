import { expect, it } from 'vitest'
import type { DataByKind, Kind, LocalRec } from '../../shared/types'
import { journalAsText } from './export'

const rec = <K extends Kind>(kind: K, date: string | null, data: DataByKind[K], deleted: 0 | 1 = 0): LocalRec =>
  ({ id: kind + date, kind, date, data, updatedAt: 1, deleted, vv: { a: 1 }, by: 'a', dirty: 0 })

it('writes the journal in date order, leaving out what was deleted', () => {
  const t = journalAsText([
    rec('note', '2026-12-19', { text: 'Second day' }),
    rec('note', '2026-12-18', { text: 'First day' }),
    rec('mood', '2026-12-19', { joy: 4, fear: 1 }),
    rec('song', '2026-12-19', { title: 'Pink Moon', artist: 'Nick Drake', source: 'manual' }),
    rec('todo', '2026-12-19', { text: 'Call Grandma', done: true, at: 1 }),
    rec('todo', '2026-12-17', { text: 'Gone', done: true, at: 1 }, 1),
    rec('event', '2026-12-19', { title: 'Market', start: '10:00', end: '11:00' }),
    rec('goal', null, { title: 'Read', period: 'year', periodKey: '2026', progress: 40, track: true, done: false, at: 1 }),
  ])
  expect(t.indexOf('First day')).toBeLessThan(t.indexOf('Second day'))
  for (const s of ['Joy 4, Fear 1', 'Pink Moon by Nick Drake', '[x] Call Grandma', '10:00–11:00 Market', '[ ] Read (2026), 40%']) expect(t).toContain(s)
  expect(t).not.toContain('Gone')
})

it('includes the feeling chosen on the pad', () => {
  const t = journalAsText([rec('mood', '2026-12-19', { feel: { x: 3, y: 1, word: 'content' }, joy: 2 })])
  expect(t).toContain('Feeling: Felt content, Joy 2')
})
