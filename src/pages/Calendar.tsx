import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import type { LocalRec } from '../../shared/types.ts'
import { Icon } from '../components/icons.tsx'
import { EMOTION_NAMES } from '../components/Mood.tsx'
import { clock, Schedule, sortEvents, type Draft } from '../components/Schedule.tsx'
import { Art } from '../components/Song.tsx'
import { Todos } from '../components/Todos.tsx'
import { EMOTIONS } from '../../shared/types.ts'
import { addDays, addMonths, fmt, monthGrid, today, weekDays } from '../lib/dates.ts'
import { dayRec, db, live } from '../lib/db.ts'
import { layoutEvents, toTime } from '../lib/layout.ts'
import { go } from '../lib/route.ts'

export type View = 'day' | 'week' | 'month'
type DayItems = { events: LocalRec<'event'>[]; todos: LocalRec<'todo'>[]; written: boolean }
const NONE: DayItems = { events: [], todos: [], written: false }

function useDays(days: string[]) {
  const from = days[0]
  const to = days[days.length - 1]
  return useLiveQuery(async () => {
    const map: Record<string, DayItems> = {}
    for (const r of live(await db.records.where('date').between(from, to, true, true).toArray())) {
      const d = (map[r.date!] ??= { events: [], todos: [], written: false })
      if (r.kind === 'event') d.events.push(r as unknown as LocalRec<'event'>)
      else if (r.kind === 'todo') d.todos.push(r as unknown as LocalRec<'todo'>)
      else if (r.kind === 'note' && (r.data as { text: string }).text.trim()) d.written = true
    }
    return map
  }, [from, to]) ?? {}
}

export function Calendar({ view, date }: { view: View; date: string }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const show = (v: View, d: string) => { setDraft(null); go(`calendar/${v}/${d}`) }
  const step = (n: number) => show(view, view === 'month' ? addMonths(date, n) : addDays(date, view === 'week' ? 7 * n : n))
  const week = weekDays(date)
  const label = view === 'month' ? fmt(date, { month: 'long' })
    : view === 'day' ? fmt(date, { weekday: 'short', day: 'numeric', month: 'long' })
    : `${fmt(week[0], { day: 'numeric', month: 'short' })} – ${fmt(week[6], { day: 'numeric', month: 'short' })}`
  return (
    <div className="calendar">
      <header className="cal-head">
        <div className="stepper">
          <button className="icon-btn" onClick={() => step(-1)} aria-label={`Previous ${view}`}><Icon name="left" /></button>
          <h1 aria-live="polite">{label}</h1>
          <button className="icon-btn" onClick={() => step(1)} aria-label={`Next ${view}`}><Icon name="right" /></button>
        </div>
        <div className="stepper year">
          <button className="icon-btn" onClick={() => show(view, addMonths(date, -12))} aria-label="Previous year"><Icon name="left" /></button>
          <strong>{date.slice(0, 4)}</strong>
          <button className="icon-btn" onClick={() => show(view, addMonths(date, 12))} aria-label="Next year"><Icon name="right" /></button>
        </div>
        <button className="btn quiet" onClick={() => show(view, today())}>Today</button>
        <div className="segmented" role="group" aria-label="Calendar view">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} aria-pressed={v === view} onClick={() => show(v, date)}>{v[0].toUpperCase() + v.slice(1)}</button>
          ))}
        </div>
      </header>
      {view === 'month' ? <Month date={date} onPick={(d) => show('month', d)} />
        : <Hours days={view === 'week' ? week : [date]} date={date} onPick={(d) => show(view, d)}
            onSlot={(d, start) => { if (d !== date) go(`calendar/${view}/${d}`); setDraft({ date: d, start }) }}
            onEvent={(rec) => { if (rec.date !== date) go(`calendar/${view}/${rec.date}`); setDraft({ rec, date: rec.date! }) }} />}
      <DayPanel date={date} draft={draft} setDraft={setDraft} />
    </div>
  )
}

function Month({ date, onPick }: { date: string; onPick: (d: string) => void }) {
  const days = monthGrid(date)
  const items = useDays(days)
  return (
    <div className="month">
      {days.slice(0, 7).map((d) => <div className="dow" key={d}>{fmt(d, { weekday: 'short' })}</div>)}
      {days.map((d) => {
        const { events, todos, written } = items[d] ?? NONE
        const open = todos.filter((t) => !t.data.done).length
        const extra = events.length - 2
        const about = [fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }), written && 'reflection written',
          events.length && `${events.length} event${events.length > 1 ? 's' : ''}`, todos.length && `${todos.length - open} of ${todos.length} to-dos done`].filter(Boolean).join(', ')
        return (
          <button key={d} className={`cell${d.slice(0, 7) === date.slice(0, 7) ? '' : ' outside'}${d === today() ? ' is-today' : ''}`}
            aria-pressed={d === date} aria-label={about} onClick={() => onPick(d)}>
            <span className="num">{Number(d.slice(8))}{written && <i className="dot" title="Reflection written" />}</span>
            {sortEvents(events).slice(0, 2).map((e) => <span className="chip" key={e.id}>{e.data.title}</span>)}
            {extra > 0 && <span className="more">{extra} more</span>}
            {todos.length > 0 && <span className="more">{open ? `${open} to do` : 'All done'}</span>}
            {(events.length > 0 || todos.length > 0) && <span className="marks" aria-hidden="true" />}
          </button>
        )
      })}
    </div>
  )
}

function Hours({ days, date, onPick, onSlot, onEvent }: {
  days: string[]; date: string; onPick: (d: string) => void
  onSlot: (d: string, start: string) => void; onEvent: (e: LocalRec<'event'>) => void
}) {
  const items = useDays(days)
  const scroller = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { scroller.current!.scrollTop = 7 * 48 }, [])
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(t) }, [])
  const px = 48 / 60
  return (
    <div className="hours" ref={scroller} style={{ '--days': days.length } as React.CSSProperties}>
      <div className="hours-head">
        <span />
        {days.map((d) => (
          <div key={d}>
            <button className={`hours-day${d === today() ? ' is-today' : ''}`} aria-pressed={d === date} onClick={() => onPick(d)}>
              {fmt(d, { weekday: 'short' })} <b>{Number(d.slice(8))}</b>
            </button>
            {(items[d]?.events ?? []).filter((e) => !e.data.start).map((e) => <button className="chip" key={e.id} onClick={() => onEvent(e)}>{e.data.title}</button>)}
            {(items[d]?.todos ?? []).filter((t) => !t.data.done).slice(0, 3).map((t) => <button className="chip task" key={t.id} onClick={() => onPick(d)}>{t.data.text}</button>)}
          </div>
        ))}
      </div>
      <div className="hours-body">
        <div className="gutter">{Array.from({ length: 23 }, (_, h) => <span key={h} style={{ top: (h + 1) * 48 }}>{clock(toTime((h + 1) * 60)).replace(/:00/, '')}</span>)}</div>
        {days.map((d) => {
          const timed = (items[d]?.events ?? []).filter((e) => e.data.start)
          const boxes = layoutEvents(timed.map((e) => ({ id: e.id, start: e.data.start!, end: e.data.end })))
          return (
            <div className="track" key={d} onClick={(ev) => {
              if (ev.target !== ev.currentTarget) return
              const y = ev.clientY - ev.currentTarget.getBoundingClientRect().top
              onSlot(d, toTime(Math.min(1410, Math.floor(y / px / 30) * 30)))
            }}>
              {d === today() && <i className="now" style={{ top: (now.getHours() * 60 + now.getMinutes()) * px }} />}
              {timed.map((e) => {
                const b = boxes[e.id]
                return (
                  <button key={e.id} className="timed" onClick={() => onEvent(e)}
                    style={{ top: b.top * px, height: Math.max(20, b.height * px - 2), left: `${(b.col / b.cols) * 100}%`, width: `calc(${100 / b.cols}% - 3px)` }}>
                    <b>{e.data.title}</b>{b.height >= 45 && <span>{clock(e.data.start!)}</span>}
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function DayPanel({ date, draft, setDraft }: { date: string; draft: Draft | null; setDraft: (d: Draft | null) => void }) {
  const day = useLiveQuery(async () => ({ note: await dayRec('note', date), mood: await dayRec('mood', date), song: await dayRec('song', date) }), [date])
  const text = day?.note?.data.text.trim()
  const moods = EMOTIONS.filter((e) => day?.mood?.data[e])
  return (
    <aside className="day-panel" aria-label="Chosen day">
      <h2 className="panel-date">{fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      <Schedule date={date} draft={draft} setDraft={setDraft} />
      <Todos date={date} />
      <section className="block">
        <h2>Reflection</h2>
        {text ? <p className="excerpt">{text}</p> : <p className="hint">Nothing written for this day.</p>}
        {moods.length > 0 && <p className="hint">{moods.map((e) => `${EMOTION_NAMES[e]} ${day!.mood!.data[e]}`).join(', ')}</p>}
        {day?.song && <div className="song"><Art src={day.song.data.art} /><div className="song-text"><strong>{day.song.data.title}</strong><span>{day.song.data.artist}</span></div></div>}
        <a className="btn" href={`#/day/${date}`}>{text ? 'Open this day' : 'Write about this day'}</a>
      </section>
    </aside>
  )
}
