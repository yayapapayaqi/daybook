import { useLiveQuery } from 'dexie-react-hooks'
import { Icon } from '../components/icons.tsx'
import { Tile } from '../components/Sleeve.tsx'
import { addDays, addMonths, fmt, monthGrid, today } from '../lib/dates.ts'
import { db } from '../lib/db.ts'
import { daysBetween, type Day } from '../lib/recap.ts'
import { Art } from '../components/Song.tsx'
import { useSettings } from '../lib/settings.ts'

const lastOfMonth = (first: string) => addDays(addMonths(first, 1), -1)

function useDays(from: string, to: string) {
  return useLiveQuery(async () => daysBetween(await db.records.where('date').between(from, to, true, true).toArray(), from, to), [from, to])
}

/** Every day as a square in its colour. A month shows covers; a year shows 365 squares of colour. */
export function Mosaic({ month, year }: { month?: string; year?: number }) {
  const classic = useSettings()?.classic
  return (
    <div className="mosaic-page">
      {month ? <MonthView first={`${month}-01`} classic={classic} /> : <YearView year={year ?? Number(today().slice(0, 4))} />}
    </div>
  )
}

function Head({ title, prev, next, view, here, children }: { title: string; prev: string; next: string; view: 'month' | 'year'; here: string; children?: React.ReactNode }) {
  return (
    <header className="page-head">
      <div className="stepper">
        <a className="icon-btn" href={prev} aria-label={`Previous ${view}`}><Icon name="left" /></a>
        <h1 aria-live="polite">{title}</h1>
        <a className="icon-btn" href={next} aria-label={`Next ${view}`}><Icon name="right" /></a>
      </div>
      <div className="segmented" role="group" aria-label="Show">
        <a role="button" aria-pressed={view === 'month'} href={view === 'month' ? undefined : `#/mosaic/${here.slice(0, 7)}`}>Month</a>
        <a role="button" aria-pressed={view === 'year'} href={view === 'year' ? undefined : `#/mosaic/${here.slice(0, 4)}`}>Year</a>
      </div>
      {children}
    </header>
  )
}

function MonthView({ first, classic }: { first: string; classic?: boolean }) {
  const last = lastOfMonth(first)
  const grid = monthGrid(first)
  const days = useDays(grid[0], grid[grid.length - 1])
  const now = today()
  if (!days) return null
  const inMonth = days.filter((d) => d.date >= first && d.date <= last)
  const past = inMonth.filter((d) => d.date <= now)
  const kept = past.filter((d) => d.remembered).length
  const monthName = fmt(first, { month: 'long' })
  const isNow = first.slice(0, 7) === now.slice(0, 7)
  return (
    <>
      <Head title={`${monthName} ${first.slice(0, 4)}`} view="month" here={first}
        prev={`#/mosaic/${addMonths(first, -1).slice(0, 7)}`} next={`#/mosaic/${addMonths(first, 1).slice(0, 7)}`}>
        {classic && <a className="btn quiet" href={`#/calendar/month/${isNow ? now : first}`}>Schedule</a>}
      </Head>
      <p className="page-sub">{past.length === 0 ? `${monthName} hasn't started yet.`
        : kept === 0 ? `Nothing kept in ${monthName} yet.` : `${kept} of ${past.length} ${past.length === 1 ? 'day' : 'days'} kept${isNow ? ' so far' : ''}.`}</p>
      <div className="mosaic-layout">
      <div className="mosaic">
        {grid.slice(0, 7).map((d) => <span className="dow" key={d} aria-hidden="true">{fmt(d, { weekday: 'narrow' })}</span>)}
        {days.map((d) => d.date < first || d.date > last ? <span key={d.date} className="tile outside" aria-hidden="true" /> : (
          <a key={d.date} href={`#/day/${d.date}`} className="tile-link" title={describe(d)}>
            <Tile date={d.date} song={d.song} feel={d.feel} remembered={d.remembered} future={d.date > now} current={d.date === now} label={describe(d)} />
          </a>
        ))}
      </div>
      {kept > 0 && <MonthSide days={inMonth} first={first} />}
      </div>
      {kept === 0 && past.length > 0 && (
        <div className="empty">
          <p>Each day you keep fills a square here with the colour of its song, or of how it felt.</p>
          <a className="btn" href={`#/day/${isNow ? now : last}`}>{isNow ? 'Keep tonight' : `Fill in ${fmt(last, { day: 'numeric', month: 'long' })}`}</a>
        </div>
      )}
    </>
  )
}

function MonthSide({ days, first }: { days: Day[]; first: string }) {
  const songs = days.filter((d) => d.song)
  const counts = new Map<string, { d: Day; n: number }>()
  for (const d of songs) {
    const k = `${d.song!.title}|${d.song!.artist}`.toLowerCase()
    const seen = counts.get(k)
    if (seen) seen.n++
    else counts.set(k, { d, n: 1 })
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n)[0]
  const feels = new Map<string, number>()
  for (const d of days) if (d.feel) feels.set(d.feel.word, (feels.get(d.feel.word) ?? 0) + 1)
  const feel = [...feels.entries()].sort((a, b) => b[1] - a[1])[0]
  return (
    <aside className="mosaic-side" aria-label="This month">
      {top && (
        <div className="side-fact">
          <small>{top.n > 1 ? 'On repeat' : 'First song'}</small>
          <div className="chosen"><Art src={top.d.song!.art} song={top.d.song} /><span className="song-text"><strong>{top.d.song!.title}</strong><span>{top.d.song!.artist}{top.n > 1 && `, ${top.n} days`}</span></span></div>
        </div>
      )}
      {feel && <div className="side-fact"><small>Felt most</small><strong className="feel-word">{feel[0]}</strong></div>}
      <a className="btn" href={`#/review/month/${first.slice(0, 7)}`}>{fmt(first, { month: 'long' })}'s recap</a>
    </aside>
  )
}

function describe(d: Day) {
  const parts = [fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })]
  if (d.song) parts.push(`${d.song.title}${d.song.artist ? ` by ${d.song.artist}` : ''}`)
  if (d.feel) parts.push(d.feel.word)
  if (!d.remembered) parts.push('nothing kept')
  return parts.join(', ')
}

function YearView({ year }: { year: number }) {
  const days = useDays(`${year}-01-01`, `${year}-12-31`)
  const now = today()
  if (!days) return null
  const past = days.filter((d) => d.date <= now)
  const kept = past.filter((d) => d.remembered).length
  const start = days.find((d) => d.remembered)?.date
  return (
    <>
      <Head title={String(year)} view="year" here={String(year) === now.slice(0, 4) ? now : `${year}-01-01`} prev={`#/mosaic/${year - 1}`} next={`#/mosaic/${year + 1}`} />
      <p className="page-sub">{past.length === 0 ? `${year} hasn't started yet.` : !start ? `Nothing kept in ${year} yet.`
        : `${kept} ${kept === 1 ? 'day' : 'days'} kept since ${fmt(start, { day: 'numeric', month: 'long' })}.`}</p>
      <div className="year-mosaic">
        {Array.from({ length: 12 }, (_, m) => {
          const first = `${year}-${String(m + 1).padStart(2, '0')}-01`
          const offset = (new Date(year, m, 1).getDay() + 6) % 7
          const mine = days.filter((d) => d.date.slice(0, 7) === first.slice(0, 7))
          return (
            <a key={m} className="year-month" href={`#/mosaic/${first.slice(0, 7)}`} aria-label={`${fmt(first, { month: 'long' })}: ${mine.filter((d) => d.remembered).length} days kept`}>
              <span>{fmt(first, { month: 'short' })}</span>
              <span className="pixels7" aria-hidden="true">
                {Array.from({ length: offset }, (_, i) => <i key={`o${i}`} className="pad" />)}
                {mine.map((d) => <i key={d.date} className={d.date > now ? 'future' : d.remembered ? '' : 'missed'} style={d.colour ? { background: d.colour } : undefined} />)}
              </span>
            </a>
          )
        })}
      </div>
      <div className="row"><a className="btn" href={`#/review/${year}`}>{year} in review</a></div>
    </>
  )
}
