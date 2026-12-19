export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
export const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export interface Box { top: number; height: number; col: number; cols: number }
interface Timed { id: string; start: string; end: string | null }

/** Positions in minutes. Events that overlap, directly or through a chain, share the width. */
export function layoutEvents(events: Timed[]) {
  const items = events
    .map((e) => {
      const s = toMin(e.start)
      const end = e.end && toMin(e.end) > s ? toMin(e.end) : s + 60
      return { id: e.id, s, e: Math.min(1440, end) }
    })
    .sort((a, b) => a.s - b.s || b.e - a.e)
  const out: Record<string, Box> = {}
  let group: typeof items = []
  let groupEnd = -1
  const flush = () => {
    const colEnds: number[] = []
    const cols = group.map((it) => {
      let c = colEnds.findIndex((end) => end <= it.s)
      if (c < 0) c = colEnds.length
      colEnds[c] = it.e
      return c
    })
    group.forEach((it, i) => { out[it.id] = { top: it.s, height: it.e - it.s, col: cols[i], cols: colEnds.length } })
    group = []
  }
  for (const it of items) {
    if (it.s >= groupEnd) flush()
    group.push(it)
    groupEnd = Math.max(groupEnd, it.e)
  }
  flush()
  return out
}
