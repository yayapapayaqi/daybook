import { EMOTIONS, type DataByKind, type Emotion, type Feel, type LocalRec } from '../../shared/types.ts'
import { addDays } from './dates.ts'
import { feelColour } from './feel.ts'
import { daysBetween } from './recap.ts'
import { countWords } from './words.ts'

export type MoodAverages = Record<Emotion, number | null>
export interface TopSong { title: string; artist: string; art?: string; url?: string; count: number }
export type Review = ReturnType<typeof buildReview>

const average = (moods: DataByKind['mood'][]): MoodAverages =>
  Object.fromEntries(EMOTIONS.map((e) => {
    const v = moods.map((m) => m[e]).filter((x): x is number => typeof x === 'number')
    return [e, v.length ? v.reduce((a, b) => a + b, 0) / v.length : null]
  })) as MoodAverages

const top = <T extends { count: number }>(m: Map<string, T>) => [...m.values()].sort((a, b) => b.count - a.count).slice(0, 5)

export function buildReview(recs: LocalRec[], year: number) {
  const y = String(year)
  const mine = recs.filter((r) => !r.deleted && r.date?.startsWith(y))
  const wordsByDay: Record<string, number> = {}
  const wordsByMonth = Array<number>(12).fill(0)
  const moodByDay: Record<string, DataByKind['mood']> = {}
  const feels: Feel[] = []
  const songs = new Map<string, TopSong>()
  const artists = new Map<string, { artist: string; count: number }>()
  let todosDone = 0

  for (const r of mine.sort((a, b) => (a.date! < b.date! ? -1 : 1))) {
    if (r.kind === 'note') {
      const n = countWords((r.data as DataByKind['note']).text)
      if (n) { wordsByDay[r.date!] = n; wordsByMonth[Number(r.date!.slice(5, 7)) - 1] += n }
    } else if (r.kind === 'mood') {
      const { feel, ...rated } = r.data as DataByKind['mood']
      if (Object.keys(rated).length) moodByDay[r.date!] = rated
      if (feel) feels.push(feel)
    } else if (r.kind === 'song') {
      const s = r.data as DataByKind['song']
      const artist = s.artist.trim().toLowerCase()
      const key = `${s.title.trim().toLowerCase()}|${artist}`
      const seen = songs.get(key)
      if (seen) { seen.count++; seen.art ??= s.art; seen.url ??= s.url }
      else songs.set(key, { title: s.title.trim(), artist: s.artist.trim(), art: s.art, url: s.url, count: 1 })
      if (artist) {
        const a = artists.get(artist)
        if (a) a.count++
        else artists.set(artist, { artist: s.artist.trim(), count: 1 })
      }
    } else if (r.kind === 'todo' && (r.data as DataByKind['todo']).done) todosDone++
  }

  const days = Object.keys(wordsByDay)
  let streak = 0
  let run = 0
  days.forEach((d, i) => {
    run = i && addDays(days[i - 1], 1) === d ? run + 1 : 1
    streak = Math.max(streak, run)
  })
  const longestDay = days.reduce<string | null>((best, d) => (!best || wordsByDay[d] > wordsByDay[best] ? d : best), null)
  const moods = Object.entries(moodByDay)
  const goalsDone = recs.filter((r) => !r.deleted && r.kind === 'goal' && (r.data as DataByKind['goal']).done
    && (r.data as DataByKind['goal']).periodKey.startsWith(y)).length

  const feelWords = new Map<string, { word: string; count: number; colour: string }>()
  for (const f of feels) {
    const seen = feelWords.get(f.word)
    if (seen) seen.count++
    else feelWords.set(f.word, { word: f.word, count: 1, colour: feelColour(f) })
  }
  const calendar = daysBetween(mine, `${y}-01-01`, `${y}-12-31`)

  return {
    year,
    empty: !days.length && !moods.length && !songs.size && !feels.length,
    calendar,
    daysKept: calendar.filter((d) => d.remembered).length,
    feelWords: [...feelWords.values()].sort((a, b) => b.count - a.count).slice(0, 8),
    daysWritten: days.length,
    words: days.reduce((a, d) => a + wordsByDay[d], 0),
    longest: longestDay ? { date: longestDay, words: wordsByDay[longestDay] } : null,
    streak, wordsByMonth,
    topSongs: top(songs), topArtists: top(artists),
    moodYear: average(moods.map(([, m]) => m)),
    moodByMonth: wordsByMonth.map((_, i) => average(moods.filter(([d]) => Number(d.slice(5, 7)) === i + 1).map(([, m]) => m))),
    moodByDay, todosDone, goalsDone,
  }
}
