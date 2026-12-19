import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { LocalRec } from '../../shared/types.ts'
import { byDay, newId, putRec, removeRec } from '../lib/db.ts'
import { toMin, toTime } from '../lib/layout.ts'
import { Icon } from './icons.tsx'

export const clock = (t: string) =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2026, 0, 1, Number(t.slice(0, 2)), Number(t.slice(3))))
export const sortEvents = (e: LocalRec<'event'>[]) => e.toSorted((a, b) => (a.data.start ?? '').localeCompare(b.data.start ?? ''))

export type Draft = { rec?: LocalRec<'event'>; date: string; start?: string }

export function EventForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const e = draft.rec?.data
  const first = draft.start ?? e?.start ?? '09:00'
  const [title, setTitle] = useState(e?.title ?? '')
  const [date, setDate] = useState(draft.date)
  const [allDay, setAllDay] = useState(e ? e.start === null : false)
  const [start, setStart] = useState(first)
  const [end, setEnd] = useState(e?.end ?? toTime(Math.min(toMin(first) + 60, 1439)))
  const backwards = !allDay && !!start && !!end && end <= start
  return (
    <form className="stack event-form" onSubmit={(ev) => {
      ev.preventDefault()
      if (backwards || !title.trim()) return
      void putRec('event', draft.rec?.id ?? newId(), date, { title: title.trim(), start: allDay ? null : start, end: allDay ? null : end })
      onClose()
    }}>
      <input autoFocus value={title} onChange={(x) => setTitle(x.target.value)} placeholder="What's happening?" aria-label="Event name" maxLength={200} required />
      <label className="field">Date<input type="date" value={date} onChange={(x) => setDate(x.target.value)} required /></label>
      <label className="check"><input type="checkbox" checked={allDay} onChange={(x) => setAllDay(x.target.checked)} />All day</label>
      {!allDay && (
        <div className="row">
          <label className="field">From<input type="time" value={start} required onChange={(x) => {
            const v = x.target.value
            // Moving the start keeps the event the same length.
            if (v && start && end > start) setEnd(toTime(Math.min(toMin(v) + toMin(end) - toMin(start), 1439)))
            setStart(v)
          }} /></label>
          <label className="field">To<input type="time" value={end} required onChange={(x) => setEnd(x.target.value)} /></label>
        </div>
      )}
      {backwards && <p className="hint" role="alert">The end time needs to be after the start.</p>}
      <div className="row">
        <button className="btn" disabled={backwards || !title.trim()}>Save event</button>
        <button type="button" className="btn quiet" onClick={onClose}>Cancel</button>
        {draft.rec && <button type="button" className="btn quiet" onClick={() => { void removeRec(draft.rec!); onClose() }}>Delete</button>}
      </div>
    </form>
  )
}

export function Schedule({ date, draft, setDraft }: { date: string; draft: Draft | null; setDraft: (d: Draft | null) => void }) {
  const events = useLiveQuery(() => byDay('event', date), [date])
  return (
    <section className="block">
      <h2>Schedule</h2>
      {!!events?.length && (
        <ul className="plain">
          {sortEvents(events).map((e) => (
            <li key={e.id}><button className="event-row" onClick={() => setDraft({ rec: e, date: e.date! })}>
              <span className="when">{e.data.start ? clock(e.data.start) : 'All day'}</span><span>{e.data.title}</span>
            </button></li>
          ))}
        </ul>
      )}
      {draft ? <EventForm key={`${draft.rec?.id}${draft.date}${draft.start}`} draft={draft} onClose={() => setDraft(null)} />
        : <button className="btn quiet add-event" onClick={() => setDraft({ date })}><Icon name="plus" size={18} />Add event</button>}
    </section>
  )
}
