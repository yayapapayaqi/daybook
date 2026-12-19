import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Icon } from '../components/icons.tsx'
import { Tile } from '../components/Sleeve.tsx'
import { Art } from '../components/Song.tsx'
import { addDays, addMonths, fmt, startOfWeek, today } from '../lib/dates.ts'
import { db } from '../lib/db.ts'
import { buildRecap, type Recap as Data } from '../lib/recap.ts'
import { recapCard, shareImage } from '../lib/share.ts'

export type Span = 'week' | 'month' | 'year'

export function RecapTabs({ span, date }: { span: Span; date: string }) {
  return (
    <div className="segmented" role="group" aria-label="Recap for a">
      {(['week', 'month', 'year'] as Span[]).map((s) => (
        <a key={s} role="button" aria-pressed={s === span}
          href={s === span ? undefined : s === 'year' ? `#/review/${date.slice(0, 4)}` : `#/review/${s}/${s === 'month' ? date.slice(0, 7) : date}`}>
          {s[0].toUpperCase() + s.slice(1)}
        </a>
      ))}
    </div>
  )
}

/** A week or a month at a glance, ready to share. */
export function Recap({ span, date }: { span: 'week' | 'month'; date: string }) {
  const from = span === 'week' ? startOfWeek(date) : `${date.slice(0, 7)}-01`
  const to = span === 'week' ? addDays(from, 6) : addDays(addMonths(from, 1), -1)
  const recs = useLiveQuery(() => db.records.where('date').between(from, to, true, true).toArray(), [from, to])
  if (!recs) return null
  const r = buildRecap(recs, from, to)
  const now = today()
  const current = from <= now && now <= to
  const title = span === 'month' ? fmt(from, { month: 'long', year: 'numeric' })
    : `${fmt(from, { day: 'numeric', month: 'short' })} – ${fmt(to, { day: 'numeric', month: 'short' })}`
  const step = (n: number) => span === 'week' ? `#/review/week/${addDays(from, 7 * n)}` : `#/review/month/${addMonths(from, n).slice(0, 7)}`
  return (
    <div className="recap">
      <header className="page-head">
        <div className="stepper">
          <a className="icon-btn" href={step(-1)} aria-label={`Previous ${span}`}><Icon name="left" /></a>
          <h1 aria-live="polite">{span === 'week' ? (current ? 'This week' : title) : title}</h1>
          <a className="icon-btn" href={step(1)} aria-label={`Next ${span}`}><Icon name="right" /></a>
        </div>
        <RecapTabs span={span} date={current ? now : from} />
      </header>
      {from > now ? (
        <div className="empty"><p>This {span} hasn't started yet.</p><a className="btn" href={`#/review/${span}/${span === 'week' ? now : now.slice(0, 7)}`}>Go to this {span}</a></div>
      ) : r.remembered === 0 ? (
        <div className="empty">
          <p>Nothing kept {current ? `this ${span}` : `in ${span === 'month' ? fmt(from, { month: 'long' }) : 'this week'}`} yet. Keep a few days and they'll add up to something here.</p>
          <a className="btn" href={`#/day/${current ? now : to}`}>{current ? 'Keep tonight' : 'Fill in a day'}</a>
        </div>
      ) : <Body r={r} span={span} title={span === 'week' ? `Week of ${fmt(from, { day: 'numeric', month: 'short' })}` : fmt(from, { month: 'long' })} current={current} />}
    </div>
  )
}

function Body({ r, span, title, current }: { r: Data; span: 'week' | 'month'; title: string; current: boolean }) {
  const [sharing, setSharing] = useState('')
  const now = today()
  // Songs in the order they were chosen, each once, with how many days it was picked.
  const soundtrack = [...new Map(r.songs.map((s) => [`${s.title}|${s.artist}`.toLowerCase(), s])).values()]
    .map((s) => ({ ...s, count: r.songs.filter((t) => `${t.title}|${t.artist}`.toLowerCase() === `${s.title}|${s.artist}`.toLowerCase()).length }))
    .sort((a, b) => b.count - a.count || a.date.localeCompare(b.date))
  const [allFeelings, setAllFeelings] = useState(false)
  const feelings = allFeelings ? r.feelings : r.feelings.slice(0, 6)
  const [allSongs, setAllSongs] = useState(false)
  const share = async () => {
    setSharing('Making the picture…')
    try {
      const blob = await recapCard(r, title, current ? `My ${span} so far` : `My ${span}`)
      const how = await shareImage(blob, `daybook-${r.from}.png`, `My ${span} in Daybook`)
      setSharing(how === 'saved' ? 'Saved the picture to your downloads.' : '')
    } catch (e) { setSharing((e as Error).message) }
  }
  return (
    <div className="recap-body">
      <section className="recap-hero">
        <div className="recap-facts">
          <p className="big-stat"><b>{r.remembered}</b> of {r.elapsed} {r.elapsed === 1 ? 'day' : 'days'} kept</p>
          {r.summary && <p className="lead">It felt <strong>{r.summary.phrase}</strong>.</p>}
          {soundtrack[0] && <p className="hint">{soundtrack[0].count > 1 ? 'On repeat' : 'Soundtrack'}: <strong>{soundtrack[0].title}</strong>{soundtrack[0].artist && ` by ${soundtrack[0].artist}`}</p>}
          <div className="row">
            <button className="btn" onClick={() => void share()}><Icon name="share" size={18} />Share this {span}</button>
            {sharing && <span className="hint" role="status">{sharing}</span>}
          </div>
        </div>
        <div className={span === 'week' ? 'mosaic week' : 'mosaic'}>
          {r.days.slice(0, 7).map((d, i) => <span className="dow" key={i} aria-hidden="true">{fmt(addDays(startOfWeek(r.from), i), { weekday: 'narrow' })}</span>)}
          {span === 'month' && Array.from({ length: (new Date(`${r.from}T12:00`).getDay() + 6) % 7 }, (_, i) => <span key={i} className="tile outside" aria-hidden="true" />)}
          {r.days.map((d) => (
            <a key={d.date} href={`#/day/${d.date}`} className="tile-link">
              <Tile date={d.date} song={d.song} feel={d.feel} remembered={d.remembered} future={d.date > now}
                label={`${fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}${d.feel ? `, ${d.feel.word}` : ''}${d.remembered ? '' : ', nothing kept'}`} />
            </a>
          ))}
        </div>
      </section>

      {r.feelings.length > 0 && (
        <section className="recap-card">
          <h2>How it felt</h2>
          <ul className="plain chips">
            {feelings.map((f) => <li key={f.word} style={{ '--c': f.colour } as React.CSSProperties}><span>{f.word}</span>{f.count > 1 && <b>×{f.count}</b>}</li>)}
          </ul>
          {r.feelings.length > 6 && <button className="link-btn" onClick={() => setAllFeelings(!allFeelings)}>{allFeelings ? 'Show fewer' : `And ${r.feelings.length - 6} more`}</button>}
          {r.best && <p className="hint">Brightest day: <a href={`#/day/${r.best.date}`}>{fmt(r.best.date, { weekday: 'long', day: 'numeric', month: 'long' })}</a>, when you felt {r.best.word}.</p>}
        </section>
      )}

      {soundtrack.length > 0 && (
        <section className="recap-card">
          <h2>Your soundtrack</h2>
          <ol className="plain soundtrack">
            {(allSongs ? soundtrack : soundtrack.slice(0, 5)).map((s) => (
              <li key={`${s.title}|${s.artist}|${s.date}`}>
                <Art src={s.art} song={s} />
                <span className="song-text"><strong>{s.title}</strong><span>{s.artist}</span></span>
                <span className="count">{s.count > 1 ? `${s.count} days` : fmt(s.date, { month: 'short', day: 'numeric' })}</span>
              </li>
            ))}
          </ol>
          {soundtrack.length > 5 && <button className="link-btn" onClick={() => setAllSongs(!allSongs)}>{allSongs ? 'Show fewer' : `All ${soundtrack.length} songs`}</button>}
          {r.artists[0] && r.artists[0].count > 1 && <p className="hint">You came back to {r.artists[0].artist} on {r.artists[0].count} days.</p>}
        </section>
      )}

      {r.quote && (
        <section className="recap-card quote">
          <h2>A line you wrote</h2>
          <blockquote>
            <p>{r.quote.line}</p>
            <footer><a href={`#/day/${r.quote.date}`}>{fmt(r.quote.date, { weekday: 'long', day: 'numeric', month: 'long' })}</a></footer>
          </blockquote>
          <p className="hint">{r.words.toLocaleString()} {r.words === 1 ? 'word' : 'words'} written in all.</p>
        </section>
      )}
      {!r.feelings.length && !soundtrack.length && !r.quote && <p className="hint">Add a song or a feeling on a few days to see more here.</p>}
    </div>
  )
}
