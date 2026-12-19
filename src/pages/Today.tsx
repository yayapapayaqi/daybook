import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { reminders, turnOn } from '../lib/reminders.ts'
import type { DataByKind, Feel } from '../../shared/types.ts'
import { Editor } from '../components/Editor.tsx'
import { FeelPad } from '../components/FeelPad.tsx'
import { Icon } from '../components/icons.tsx'
import { Mood } from '../components/Mood.tsx'
import { Schedule, type Draft } from '../components/Schedule.tsx'
import { Sleeve, Tile } from '../components/Sleeve.tsx'
import { Art, Picker, removeSong, saveSong, songLink } from '../components/Song.tsx'
import { Todos } from '../components/Todos.tsx'
import { addDays, addMonths, fmt, today, weekDays } from '../lib/dates.ts'
import { db, dayRec, putRec } from '../lib/db.ts'
import { feelColour } from '../lib/feel.ts'
import { PROMPTS, promptFor } from '../lib/prompts.ts'
import { daysBetween, firstLine } from '../lib/recap.ts'
import { useSettings } from '../lib/settings.ts'
import { countWords } from '../lib/words.ts'

function useDay(date: string) {
  return useLiveQuery(async () => {
    const [song, mood, note] = await Promise.all([dayRec('song', date), dayRec('mood', date), dayRec('note', date)])
    return { song: song?.data, mood: mood?.data, text: note?.data.text ?? '' }
  }, [date])
}

const weekday = (date: string) => fmt(date, { weekday: 'long' })

export function Today({ date }: { date: string }) {
  const day = useDay(date)
  const settings = useSettings()
  const fresh = useLiveQuery(async () => (await db.records.count()) === 0, [])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [prompt, setPrompt] = usePrompt(date)
  if (!day) return null
  const isToday = date === today()
  const future = date > today()
  const feel = day.mood?.feel
  const wrote = countWords(day.text) > 0
  const done = !!day.song && !!feel && wrote
  const count = [day.song, feel, wrote].filter(Boolean).length

  return (
    <div className={done ? 'tonight is-done' : 'tonight'}>
      <header className="day-head">
        <div>
          <p className="eyebrow">{isToday ? `Tonight, ${weekday(date)}` : weekday(date)}</p>
          <h1>{fmt(date, { day: 'numeric', month: 'long' })}<span className="year"> {date.slice(0, 4)}</span></h1>
        </div>
        <div className="stepper">
          {!isToday && <a className="btn quiet" href={`#/day/${today()}`}>Back to tonight</a>}
          <a className="icon-btn" href={`#/day/${addDays(date, -1)}`} aria-label="Previous day"><Icon name="left" /></a>
          <a className="icon-btn" href={`#/day/${addDays(date, 1)}`} aria-label="Next day"><Icon name="right" /></a>
        </div>
      </header>

      <div className="tonight-grid">
        <div className="checkin">
          {fresh && (
            <div className="intro">
              <p><strong>Welcome to Daybook.</strong> Each night, keep one song, one feeling and one line. It takes about a minute, and your days add up to a mosaic and a soundtrack you'll want to look back on.</p>
            </div>
          )}
          {future && <p className="notice">This day hasn't happened yet. You can still pick a song for it, if you know what it'll be.</p>}
          {!done && <p className="progress-line" aria-live="polite">{count === 0 ? 'Three small things, about a minute.' : count === 1 ? 'Good start. Two to go.' : 'One more and the day is kept.'}</p>}

          <Step n={1} title="The song of the day" done={!!day.song}>
            <SongStep date={date} song={day.song} />
          </Step>
          <Step n={2} title="How did it feel?" done={!!feel}>
            <FeelStep date={date} feel={feel} />
          </Step>
          <Step n={3} title={prompt} done={wrote} open
            extra={!wrote && <button className="link-btn" onClick={setPrompt}>Ask me something else</button>}>
            <Editor key={date} date={date} prompt={prompt} />
          </Step>
        </div>

        <aside className="sleeve-col" aria-label="This day">
          <Sleeve date={date} song={day.song} feel={feel} text={day.text}
            empty={isToday ? 'Tonight’s sleeve is still empty. Start with a song.' : 'Nothing was kept on this day.'} />
          {done && <Kept date={date} reminderTime={settings?.reminderTime ?? '21:00'} />}
          <WeekStrip date={date} />
          {isToday && <Memory date={date} />}
        </aside>
      </div>

      {settings?.classic && (
        <section className="classic" aria-label="Plans and details">
          <h2>Plans and details</h2>
          <div className="classic-grid">
            <Todos date={date} />
            <Schedule date={date} draft={draft} setDraft={setDraft} />
            <Mood date={date} />
          </div>
        </section>
      )}
    </div>
  )
}

function Step({ n, title, done, open, extra, children }: { n: number; title: string; done: boolean; open?: boolean; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={done ? 'step done' : 'step'} aria-labelledby={`step-${n}`}>
      <div className="step-head">
        <h2 id={`step-${n}`}>
          <span className="step-mark" aria-hidden="true">{done ? <Icon name="check" size={16} /> : n}</span>
          {title}
          {done && !open && <span className="visually-hidden"> (done)</span>}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  )
}

function SongStep({ date, song }: { date: string; song?: DataByKind['song'] }) {
  const [changing, setChanging] = useState(false)
  if (song && !changing) {
    const link = songLink(song)
    return (
      <div className="chosen">
        <Art src={song.art} song={song} />
        <div className="song-text"><strong>{song.title}</strong><span>{song.artist}</span>
          {link && <a href={link.href} target="_blank" rel="noreferrer">{link.label}</a>}</div>
        <button className="btn quiet" onClick={() => setChanging(true)}>Change</button>
      </div>
    )
  }
  return <Picker autoFocus={changing}
    onPick={(s) => { void saveSong(date, s); setChanging(false) }}
    onCancel={song ? () => setChanging(false) : undefined}
    onRemove={song ? () => { void removeSong(date); setChanging(false) } : undefined} />
}

function FeelStep({ date, feel }: { date: string; feel?: Feel }) {
  const [changing, setChanging] = useState(false)
  const pick = async (f: Feel) => {
    const mood = { ...(await dayRec('mood', date))?.data }
    await putRec('mood', `mood:${date}`, date, { ...mood, feel: f })
    setChanging(false)
  }
  if (feel && !changing) {
    return (
      <div className="chosen">
        <span className="feel-swatch" style={{ background: feelColour(feel) }} aria-hidden="true" />
        <div className="song-text"><strong className="feel-word">{feel.word}</strong></div>
        <button className="btn quiet" onClick={() => setChanging(true)}>Change</button>
      </div>
    )
  }
  return <FeelPad value={feel} onPick={(f) => void pick(f)} />
}

/** Shown once all three are in: the reward, and where it leads. */
function Kept({ date, reminderTime }: { date: string; reminderTime: string }) {
  const { mode } = reminders.use()
  const [message, setMessage] = useState('')
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2026, 0, 1, Number(reminderTime.slice(0, 2)), Number(reminderTime.slice(3))))
  const month = useLiveQuery(async () => {
    const from = `${date.slice(0, 7)}-01`
    const recs = await db.records.where('date').between(from, date, true, true).toArray()
    return daysBetween(recs, from, date).filter((d) => d.remembered).length
  }, [date])
  return (
    <div className="kept" role="status">
      <p className="kept-title">{weekday(date)} is kept.</p>
      {month !== undefined && <p>That's {month} {month === 1 ? 'day' : 'days'} in {fmt(date, { month: 'long' })} so far.</p>}
      <div className="row">
        <a className="btn" href={`#/mosaic/${date.slice(0, 7)}`}>See {fmt(date, { month: 'long' })}</a>
        <a className="btn quiet" href={`#/review/week/${date}`}>This week</a>
      </div>
      {mode === 'off' && date === today() && (
        <p className="nudge">Want a nudge tomorrow? <button className="link-btn" onClick={async () => setMessage(await turnOn(reminderTime) || `Done. See you tomorrow at ${time}.`)}>Remind me at {time}</button></p>
      )}
      {message && <p className="hint">{message}</p>}
    </div>
  )
}

/** Keeps the question someone chose for a day, so it's still there when they come back. */
function usePrompt(date: string): [string, () => void] {
  const key = `prompt:${date}`
  const [chosen, setChosen] = useState<string | null>(() => localStorage.getItem(key))
  const current = chosen && PROMPTS.includes(chosen) ? chosen : promptFor(date)
  const next = () => {
    const p = PROMPTS[(PROMPTS.indexOf(current) + 11) % PROMPTS.length]
    localStorage.setItem(key, p)
    setChosen(p)
  }
  return [current, next]
}

/** A day from the past, to give a reason to come back: a year ago, else a month, else a week. */
function Memory({ date }: { date: string }) {
  const past = useLiveQuery(async () => {
    for (const [when, d] of [['A year ago today', addMonths(date, -12)], ['A month ago', addMonths(date, -1)], ['This time last week', addDays(date, -7)]] as const) {
      const recs = await db.records.where('date').equals(d).toArray()
      const [day] = daysBetween(recs, d, d)
      if (day.remembered) return { when, day }
    }
    return null
  }, [date])
  if (!past) return null
  const { when, day } = past
  return (
    <a className="memory" href={`#/day/${day.date}`}>
      <Tile date={day.date} song={day.song} feel={day.feel} remembered showNumber={false} />
      <span>
        <small>{when}, {fmt(day.date, { weekday: 'long' })}</small>
        <span>{[day.feel && `You felt ${day.feel.word}`, day.song && `${day.feel ? 'to' : 'You played'} ${day.song.title}`].filter(Boolean).join(' ') || 'You wrote'}{day.text.trim() ? ':' : '.'}</span>
        {day.text.trim() && <q>{firstLine(day.text, 80)}</q>}
      </span>
    </a>
  )
}

function WeekStrip({ date }: { date: string }) {
  const week = weekDays(date)
  const days = useLiveQuery(async () => {
    const recs = await db.records.where('date').between(week[0], week[6], true, true).toArray()
    return daysBetween(recs, week[0], week[6])
  }, [week[0]])
  if (!days) return null
  const now = today()
  const past = days.filter((d) => d.date <= now)
  const kept = past.filter((d) => d.remembered).length
  return (
    <nav className="week-strip" aria-label="This week">
      <p><strong>This week</strong> <span>{kept} of {past.length || 7} {past.length === 1 ? 'day' : 'days'} kept</span></p>
      <ol className="plain">
        {days.map((d) => (
          <li key={d.date}>
            <a href={`#/day/${d.date}`} aria-current={d.date === date ? 'date' : undefined}>
              <small>{fmt(d.date, { weekday: 'narrow' })}</small>
              <Tile date={d.date} song={d.song} feel={d.feel} remembered={d.remembered} future={d.date > now} current={d.date === date}
                label={`${fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}${d.remembered ? '' : ', nothing kept'}`} />
            </a>
          </li>
        ))}
      </ol>
      {kept >= 3 && <a className="link" href={`#/review/week/${date}`}>See the week's recap</a>}
    </nav>
  )
}
