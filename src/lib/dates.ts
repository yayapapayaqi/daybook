import type { Period } from '../../shared/types.ts'

const pad = (n: number) => String(n).padStart(2, '0')

export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Noon, so that clock changes can never push a date onto its neighbour. */
export const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const today = () => toKey(new Date())
export const isKey = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && toKey(fromKey(s)) === s

export function addDays(key: string, n: number) {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}
export function addMonths(key: string, n: number) {
  const [y, m, day] = key.split('-').map(Number)
  const last = new Date(y, m + n, 0, 12).getDate()
  return toKey(new Date(y, m - 1 + n, Math.min(day, last), 12))
}
export const startOfWeek = (key: string) => addDays(key, -((fromKey(key).getDay() + 6) % 7))
export function weekDays(key: string) {
  const s = startOfWeek(key)
  return Array.from({ length: 7 }, (_, i) => addDays(s, i))
}
export function monthGrid(key: string) {
  const first = key.slice(0, 8) + '01'
  const last = addDays(addMonths(first, 1), -1)
  const out: string[] = []
  for (let d = startOfWeek(first); d <= last; d = addDays(d, 7)) out.push(...weekDays(d))
  return out
}

/** ISO week: the week belongs to the year that holds its Thursday. */
export function weekKey(key: string) {
  const thursday = addDays(startOfWeek(key), 3)
  const year = thursday.slice(0, 4)
  let n = 1
  for (let d = addDays(thursday, -7); d.slice(0, 4) === year; d = addDays(d, -7)) n++
  return `${year}-W${pad(n)}`
}
export const periodKey = (p: Period, key: string) =>
  p === 'week' ? weekKey(key) : p === 'month' ? key.slice(0, 7) : key.slice(0, 4)
export function periodStart(p: Period, pk: string) {
  if (p === 'year') return `${pk}-01-01`
  if (p === 'month') return `${pk}-01`
  const [y, w] = pk.split('-W')
  return addDays(startOfWeek(`${y}-01-04`), (Number(w) - 1) * 7)
}
export function shiftPeriod(p: Period, pk: string, n: number) {
  const s = periodStart(p, pk)
  return periodKey(p, p === 'week' ? addDays(s, 7 * n) : addMonths(s, p === 'month' ? n : 12 * n))
}

export const fmt = (key: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, opts).format(fromKey(key))
export function periodLabel(p: Period, pk: string) {
  const s = periodStart(p, pk)
  if (p === 'year') return pk
  if (p === 'month') return fmt(s, { month: 'long', year: 'numeric' })
  const e = addDays(s, 6)
  return `${fmt(s, { day: 'numeric', month: 'short' })} – ${fmt(e, { day: 'numeric', month: 'short', year: 'numeric' })}`
}
