import type { DataByKind, Feel, LocalRec } from '../../shared/types.ts'
import { addDays, today } from './dates.ts'
import { feelColour, feelSummary } from './feel.ts'
import { hashTint } from './tint.ts'
import { countWords } from './words.ts'

type Song = DataByKind['song']
export interface Day { date: string; song?: Song; feel?: Feel; text: string; words: number; colour: string | null; remembered: boolean }

/** The colour a day is drawn in: its song's, then its feeling's. */
export function dayColour(song?: Song, feel?: Feel) {
  if (song) return song.tint ?? hashTint(`${song.title}|${song.artist}`)
  if (feel) return feelColour(feel)
  return null
}

/** The first line someone wrote, trimmed to something that fits on a card. */
export function firstLine(text: string, max = 140) {
  const line = text.trim().split(/\n+/)[0]?.trim() ?? ''
  if (line.length <= max) return line
  const cut = line.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).trimEnd()}…`
}

/** Every day from `from` to `to`, with what was kept on it. */
export function daysBetween(recs: LocalRec[], from: string, to: string): Day[] {
  const byDate = new Map<string, { song?: Song; feel?: Feel; text: string }>()
  for (const r of recs) {
    if (r.deleted || !r.date || r.date < from || r.date > to) continue
    const d = byDate.get(r.date) ?? { text: '' }
    if (r.kind === 'song') d.song = r.data as Song
    else if (r.kind === 'mood') d.feel = (r.data as DataByKind['mood']).feel
    else if (r.kind === 'note') d.text = (r.data as DataByKind['note']).text
    byDate.set(r.date, d)
  }
  const out: Day[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const d = byDate.get(date) ?? { text: '' }
    const words = countWords(d.text)
    out.push({ date, ...d, words, colour: dayColour(d.song, d.feel), remembered: !!(d.song || d.feel || words) })
  }
  return out
}

const tally = <T>(items: T[], key: (t: T) => string) => {
  const m = new Map<string, { item: T; count: number }>()
  for (const it of items) {
    const k = key(it)
    const seen = m.get(k)
    if (seen) seen.count++
    else m.set(k, { item: it, count: 1 })
  }
  return [...m.values()].sort((a, b) => b.count - a.count)
}

export type Recap = ReturnType<typeof buildRecap>

/** What a week or a month added up to. Days still to come don't count against it. */
export function buildRecap(recs: LocalRec[], from: string, to: string, now = today()) {
  const days = daysBetween(recs, from, to)
  const sofar = days.filter((d) => d.date <= now)
  const kept = days.filter((d) => d.remembered)
  const songs = kept.filter((d) => d.song).map((d) => ({ ...d.song!, date: d.date }))
  const feels = kept.flatMap((d) => (d.feel ? [d.feel] : []))
  const words = tally(feels, (f) => f.word).map(({ item, count }) => ({ word: item.word, count, colour: feelColour(item) }))
  const artists = tally(songs.filter((s) => s.artist.trim()), (s) => s.artist.trim().toLowerCase())
    .map(({ item, count }) => ({ artist: item.artist.trim(), count }))
  // The brightest day: the most pleasant feeling, then the most energy, then the most words.
  const best = kept.filter((d) => d.feel).sort((a, b) => b.feel!.x - a.feel!.x || b.feel!.y - a.feel!.y || b.words - a.words)[0]
  const lines = kept.filter((d) => d.text.trim()).map((d) => ({ date: d.date, line: firstLine(d.text) }))
  return {
    from, to, days,
    elapsed: sofar.length,
    remembered: kept.length,
    words: kept.reduce((a, d) => a + d.words, 0),
    songs, artists, feelings: words,
    summary: feelSummary(feels),
    best: best ? { date: best.date, word: best.feel!.word, line: firstLine(best.text) } : null,
    // A line to remember the period by: the one written on its brightest day, or else its longest.
    quote: (best?.text.trim() && { date: best.date, line: firstLine(best.text) })
      || lines.sort((a, b) => b.line.length - a.line.length)[0] || null,
  }
}
