import { expect, it } from 'vitest'
import type { LocalRec, Rec, Versions } from '../../shared/types'
import { reconcile } from './merge'

const note = (text: string, updatedAt: number, vv: Versions, by = Object.keys(vv)[0]): LocalRec =>
  ({ id: 'note:2026-12-19', kind: 'note', date: '2026-12-19', data: { text }, updatedAt, deleted: 0, vv, by, dirty: 0 })
const text = (r: Rec) => (r.data as { text: string }).text

it('takes the newer copy when only one side changed, whatever the clocks say', () => {
  expect(text(reconcile(note('old', 99, { a: 1 }), note('new', 1, { a: 1, b: 1 }, 'b'), 'a'))).toBe('new')
  expect(text(reconcile(note('new', 1, { a: 2 }), note('old', 99, { a: 1 }), 'a'))).toBe('new')
})
it('keeps both texts when one day was written in two places', () => {
  const m = reconcile(note('From my phone', 2, { a: 1 }), note('From my laptop', 1, { b: 1 }), 'a')
  expect(text(m)).toContain('From my phone')
  expect(text(m)).toContain('From my laptop')
  expect(m).toMatchObject({ vv: { a: 1, b: 1 }, by: 'a', dirty: 1 })
})
it('does not repeat text both sides share', () => {
  const base = 'A slow morning. '
  const l = note(base + 'Phone part.', 2, { a: 2 })
  const r = note(base + 'Laptop part.', 1, { a: 1, b: 1 }, 'b')
  expect(text(reconcile(l, r, 'a'))).toBe('A slow morning. Laptop part.\n\n· · ·\n\nPhone part.')
  expect(text(reconcile(note('Hello there', 1, { a: 1 }), note('Hello', 2, { b: 1 }), 'a'))).toBe('Hello there')
})
it('lets the latest edit win for everything else', () => {
  const todo = (done: boolean, updatedAt: number, vv: Versions): LocalRec =>
    ({ ...note('', updatedAt, vv), id: 't', kind: 'todo', data: { text: 'a', done, at: 1 } })
  expect(reconcile(todo(true, 10, { a: 1 }), todo(false, 5, { b: 1 }), 'a').data).toMatchObject({ done: true })
  expect(reconcile(todo(true, 5, { a: 1 }), todo(false, 10, { b: 1 }), 'a').data).toMatchObject({ done: false })
})

it('brings three devices to the same text, with nothing lost, in any order', () => {
  let seed = 11
  const pick = (n: number) => (seed = (seed * 16807) % 2147483647) % n
  for (let round = 0; round < 300; round++) {
    const names = ['a', 'b', 'c']
    const held: (LocalRec | undefined)[] = [undefined, undefined, undefined]
    const written: string[] = []
    for (let step = 0; step < 14; step++) {
      const i = pick(3)
      const me = names[i]
      if (pick(2)) {
        const token = `Part${round}x${step}.`
        written.push(token)
        const old = held[i]
        held[i] = { ...note(`${old ? text(old) + ' ' : ''}${token}`, pick(50), { ...old?.vv, [me]: (old?.vv[me] ?? 0) + 1 }), by: me }
      } else {
        const other = held[pick(3)]
        if (other) held[i] = reconcile(held[i], other, me)
      }
    }
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (held[j]) held[i] = reconcile(held[i], held[j]!, names[i])
    if (!written.length) continue
    const [a, b, c] = held.map((r) => text(r!))
    expect(b).toBe(a)
    expect(c).toBe(a)
    for (const token of written) expect(a).toContain(token)
  }
})
it('never lets two devices each rely on the other to hold a record', () => {
  const a = note('Same.', 5, { a: 1, b: 1 }, 'a')
  const b = note('Same.', 5, { a: 1, b: 1 }, 'b')
  const holders = [reconcile(a, b, 'a').by, reconcile(b, a, 'b').by]
  expect(holders.includes('a') && holders[0] === 'a' || holders[1] === 'b').toBe(true)
})
