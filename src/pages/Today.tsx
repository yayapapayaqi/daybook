import { useState } from 'react'
import { Editor } from '../components/Editor.tsx'
import { Icon } from '../components/icons.tsx'
import { Mood } from '../components/Mood.tsx'
import { Schedule, type Draft } from '../components/Schedule.tsx'
import { Song } from '../components/Song.tsx'
import { Todos } from '../components/Todos.tsx'
import { addDays, fmt, today } from '../lib/dates.ts'

export function Today({ date }: { date: string }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  return (
    <div className="today">
      <header className="day-head">
        <h1><span>{fmt(date, { weekday: 'long' })}</span> {fmt(date, { day: 'numeric', month: 'long', year: 'numeric' })}</h1>
        <div className="stepper">
          {date !== today() && <a className="btn quiet" href={`#/day/${today()}`}>Go to today</a>}
          <a className="icon-btn" href={`#/day/${addDays(date, -1)}`} aria-label="Previous day"><Icon name="left" /></a>
          <a className="icon-btn" href={`#/day/${addDays(date, 1)}`} aria-label="Next day"><Icon name="right" /></a>
        </div>
      </header>
      <Editor date={date} />
      <aside aria-label="About this day">
        <Todos date={date} />
        <Mood date={date} />
        <Song date={date} />
        <Schedule date={date} draft={draft} setDraft={setDraft} />
      </aside>
    </div>
  )
}
