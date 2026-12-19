import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EMOTIONS, type Emotion } from '../../shared/types.ts'
import { Face, Icon } from '../components/icons.tsx'
import { EMOTION_NAMES } from '../components/Mood.tsx'
import { Art } from '../components/Song.tsx'
import { addDays, addMonths, fmt, today } from '../lib/dates.ts'
import { db } from '../lib/db.ts'
import { buildReview, type Review as Data } from '../lib/review.ts'

const num = (n: number) => n.toLocaleString()
const plural = (n: number, one: string, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`
const avg = (v: number | null) => (v === null ? 'No ratings' : v.toFixed(1))
const monthName = (year: number, m: number, month: 'long' | 'short' | 'narrow') => fmt(`${year}-${String(m + 1).padStart(2, '0')}-01`, { month })

export function Review({ year }: { year: number }) {
  const recs = useLiveQuery(() => db.records.toArray(), [])
  const r = useMemo(() => recs && buildReview(recs, year), [recs, year])
  if (!r) return null
  return (
    <div className="review">
      <header className="cal-head">
        <h1>Year in review</h1>
        <div className="stepper year">
          <a className="icon-btn" href={`#/review/${year - 1}`} aria-label="Previous year"><Icon name="left" /></a>
          <strong>{year}</strong>
          <a className="icon-btn" href={`#/review/${year + 1}`} aria-label="Next year"><Icon name="right" /></a>
        </div>
      </header>
      {r.empty ? (
        <div className="empty">
          <p>There's nothing from {year} yet. Once you've written, rated your mood or chosen a song, your year appears here.</p>
          <a className="btn" href={`#/day/${today()}`}>Write today</a>
        </div>
      ) : <Deck r={r} />}
    </div>
  )
}

function Deck({ r }: { r: Data }) {
  const deck = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const rated = EMOTIONS.some((e) => r.moodYear[e] !== null)
  const cards = [
    <Cover key="cover" r={r} />,
    r.words > 0 && <Words key="words" r={r} />,
    r.topSongs.length > 0 && <Songs key="songs" r={r} />,
    rated && <MoodYear key="year" r={r} />,
    rated && <MoodMonths key="months" r={r} />,
    rated && <MoodDays key="days" r={r} />,
    <Closing key="end" r={r} />,
  ].filter(Boolean)
  const move = (i: number) => {
    const el = deck.current?.children[i] as HTMLElement | undefined
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const keys = useRef((_: KeyboardEvent) => {})
  keys.current = (e) => {
    if ((e.target as HTMLElement).closest('input, select, textarea, [role=grid]')) return
    if (e.key === 'ArrowRight') { e.preventDefault(); move(Math.min(cards.length - 1, at + 1)) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(Math.max(0, at - 1)) }
  }
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
  return (
    <>
      <div className="deck" ref={deck} tabIndex={0} aria-label="Cards from your year"
        onScroll={(e) => {
          const [a, b] = e.currentTarget.children as unknown as HTMLElement[]
          if (b) setAt(Math.min(cards.length - 1, Math.round(e.currentTarget.scrollLeft / (b.offsetLeft - a.offsetLeft))))
        }}>
        {cards}
      </div>
      <div className="deck-nav">
        <button className="icon-btn" disabled={at === 0} onClick={() => move(at - 1)} aria-label="Previous card"><Icon name="left" /></button>
        <span>{at + 1} of {cards.length}</span>
        <button className="icon-btn" disabled={at >= cards.length - 1} onClick={() => move(at + 1)} aria-label="Next card"><Icon name="right" /></button>
      </div>
    </>
  )
}

function Cover({ r }: { r: Data }) {
  const soFar = String(r.year) === today().slice(0, 4)
  return (
    <article className="card cover">
      <p>Your year{soFar && ', so far'}</p>
      <div className="giant">{r.year}</div>
      <p className="lead">{r.daysWritten ? `You sat down to write on ${plural(r.daysWritten, 'day')}.` : 'Here is what you kept.'}</p>
    </article>
  )
}

function Words({ r }: { r: Data }) {
  const max = Math.max(...r.wordsByMonth)
  const [on, setOn] = useState<number | null>(null)
  const m = on ?? r.wordsByMonth.indexOf(max)
  return (
    <article className="card">
      <h2>You wrote</h2>
      <div className="giant">{num(r.words)}</div>
      <p className="lead">{r.words === 1 ? 'word' : 'words'}, about {num(Math.round(r.words / r.daysWritten))} each day you wrote. Your longest entry was {fmt(r.longest!.date, { day: 'numeric', month: 'long' })}, with {num(r.longest!.words)}.</p>
      <figure>
        <div className="cols" onPointerLeave={() => setOn(null)}>
          {r.wordsByMonth.map((w, i) => (
            <span key={i} className={i === m ? 'col on' : 'col'} onPointerEnter={() => setOn(i)} onClick={() => setOn(i)}>
              <i style={{ height: `${max ? (w / max) * 100 : 0}%` }} /><small>{monthName(r.year, i, 'narrow')}</small>
            </span>
          ))}
        </div>
        <figcaption>{monthName(r.year, m, 'long')}: {plural(r.wordsByMonth[m], 'word')}</figcaption>
      </figure>
    </article>
  )
}

function Songs({ r }: { r: Data }) {
  const [first, ...rest] = r.topSongs
  const artist = r.topArtists[0]
  return (
    <article className="card">
      <h2>Your top song of the day</h2>
      <div className="top-song"><Art src={first.art} /><div><strong>{first.title}</strong><span>{first.artist}</span><span className="hint">Chosen on {plural(first.count, 'day')}</span></div></div>
      {rest.length > 0 && <ol className="plain ranks" start={2}>{rest.map((s, i) => <li key={i}><b>{i + 2}</b><Art src={s.art} /><span className="song-text"><strong>{s.title}</strong><span>{s.artist}</span></span><span className="count">{plural(s.count, 'day')}</span></li>)}</ol>}
      {artist && artist.count > 1 && <p className="lead">You came back to {artist.artist} most, on {plural(artist.count, 'day')}.</p>}
    </article>
  )
}

function MoodYear({ r }: { r: Data }) {
  const rated = EMOTIONS.filter((e) => r.moodYear[e] !== null)
  const best = Math.max(...rated.map((e) => r.moodYear[e]!))
  const lead = rated.filter((e) => r.moodYear[e] === best)
  return (
    <article className="card">
      <h2>How the year felt</h2>
      <p className="lead">{lead.length === 1 ? `${EMOTION_NAMES[lead[0]]} was your strongest feeling, at ${best.toFixed(1)} out of 5 on average.` : 'No single feeling stood above the rest.'}</p>
      <div className="bars">
        {EMOTIONS.map((e) => (
          <div className="bar" key={e}><span className="mood-name rated"><Face emotion={e} />{EMOTION_NAMES[e]}</span>
            <span className="rail"><i style={{ width: `${((r.moodYear[e] ?? 0) / 5) * 100}%` }} /></span><b>{r.moodYear[e] === null ? '–' : avg(r.moodYear[e])}</b></div>
        ))}
      </div>
    </article>
  )
}

function MoodMonths({ r }: { r: Data }) {
  const [on, setOn] = useState<[Emotion, number] | null>(null)
  return (
    <article className="card">
      <h2>Month by month</h2>
      <p className="hint" role="status">{on ? `${EMOTION_NAMES[on[0]]} in ${monthName(r.year, on[1], 'long')}: ${avg(r.moodByMonth[on[1]][on[0]])}` : 'Average rating out of 5. Point at or tap a bar for its value.'}</p>
      <div className="multiples" onPointerLeave={() => setOn(null)}>
        {EMOTIONS.map((e) => (
          <div className="multiple" key={e}>
            <span>{EMOTION_NAMES[e]}</span>
            <div className="cols small">
              {r.moodByMonth.map((m, i) => (
                <span key={i} className={on?.[0] === e && on[1] === i ? 'col on' : 'col'} onPointerEnter={() => setOn([e, i])} onClick={() => setOn([e, i])}>
                  <i style={{ height: `${((m[e] ?? 0) / 5) * 100}%` }} />
                </span>
              ))}
            </div>
          </div>
        ))}
        <div className="multiple axis"><span /><div className="cols">{r.moodByMonth.map((_, i) => <small key={i}>{monthName(r.year, i, 'narrow')}</small>)}</div></div>
      </div>
      <details><summary>See the numbers</summary>
        <div className="scroll-x"><table><thead><tr><th>Month</th>{EMOTIONS.map((e) => <th key={e}>{EMOTION_NAMES[e]}</th>)}</tr></thead>
          <tbody>{r.moodByMonth.map((m, i) => <tr key={i}><th>{monthName(r.year, i, 'short')}</th>{EMOTIONS.map((e) => <td key={e}>{m[e] === null ? '–' : avg(m[e])}</td>)}</tr>)}</tbody></table></div>
      </details>
    </article>
  )
}

function MoodDays({ r }: { r: Data }) {
  const [e, setE] = useState<Emotion>('joy')
  const [on, setOn] = useState<string | null>(null)
  const mood = on ? r.moodByDay[on] : undefined
  const ratings = EMOTIONS.filter((x) => mood?.[x]).map((x) => `${EMOTION_NAMES[x]} ${mood![x]}`)
  return (
    <article className="card">
      <h2>Day by day</h2>
      <div className="segmented" role="group" aria-label="Feeling shown">
        {EMOTIONS.map((x) => <button key={x} aria-pressed={x === e} onClick={() => setE(x)}>{EMOTION_NAMES[x]}</button>)}
      </div>
      <div className="pixels" onPointerLeave={() => setOn(null)}>
        {Array.from({ length: 12 }, (_, m) => {
          const first = `${r.year}-${String(m + 1).padStart(2, '0')}-01`
          const count = Number(addDays(addMonths(first, 1), -1).slice(8))
          return (
            <div key={m}><small>{monthName(r.year, m, 'narrow')}</small>
              {Array.from({ length: count }, (_, i) => {
                const d = addDays(first, i)
                return <i key={d} data-v={r.moodByDay[d]?.[e] ?? 0} onPointerEnter={() => setOn(d)} onClick={() => setOn(d)} />
              })}
            </div>
          )
        })}
      </div>
      <div className="scale-key"><span>1</span>{[1, 2, 3, 4, 5].map((v) => <i key={v} data-v={v} />)}<span>5</span></div>
      <p className="hint" role="status">{on ? <><a href={`#/day/${on}`}>{fmt(on, { day: 'numeric', month: 'long' })}</a>: {ratings.join(', ') || 'no ratings'}</> : 'Each square is a day. Point at or tap one to see it.'}</p>
    </article>
  )
}

function Closing({ r }: { r: Data }) {
  const facts: [string, string][] = [
    r.streak > 1 && ['Longest run of writing', plural(r.streak, 'day')],
    r.todosDone > 0 && ['To-dos finished', num(r.todosDone)],
    r.goalsDone > 0 && ['Goals reached', num(r.goalsDone)],
  ].filter((x): x is [string, string] => !!x)
  return (
    <article className="card cover">
      <h2>{facts.length ? 'And along the way' : `That was ${r.year}`}</h2>
      {facts.length > 0 && <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <a className="btn" href={`#/day/${today()}`}>Write today's page</a>
    </article>
  )
}
