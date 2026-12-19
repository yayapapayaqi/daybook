import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import type { LocalRec, Period } from '../../shared/types.ts'
import { Icon } from '../components/icons.tsx'
import { periodKey, periodLabel, shiftPeriod, today } from '../lib/dates.ts'
import { byKind, newId, patchRec, putRec, removeRec } from '../lib/db.ts'

const NAMES: Record<Period, [string, string]> = { week: ['This week', 'Add a goal for the week'], month: ['This month', 'Add a goal for the month'], year: ['This year', 'Add a goal for the year'] }

export function Goals() {
  const goals = useLiveQuery(() => byKind('goal'), [])
  return (
    <div className="goals">
      <h1>Goals</h1>
      <div className="horizons">
        {(['week', 'month', 'year'] as Period[]).map((p) => <Horizon key={p} period={p} goals={goals ?? []} />)}
      </div>
    </div>
  )
}

function Horizon({ period, goals }: { period: Period; goals: LocalRec<'goal'>[] }) {
  const current = periodKey(period, today())
  const [pk, setPk] = useState(current)
  const [title, setTitle] = useState('')
  const mine = goals.filter((g) => g.data.period === period && g.data.periodKey === pk).sort((a, b) => a.data.at - b.data.at)
  return (
    <section className="horizon" aria-label={`${NAMES[period][0]} goals`}>
      <header>
        <div><h2>{pk === current ? NAMES[period][0] : periodLabel(period, pk)}</h2>
          {pk === current ? <p className="hint">{periodLabel(period, pk)}</p> : <button className="link" onClick={() => setPk(current)}>Back to {NAMES[period][0].toLowerCase()}</button>}</div>
        <div className="stepper">
          <button className="icon-btn" aria-label={`Previous ${period}`} onClick={() => setPk(shiftPeriod(period, pk, -1))}><Icon name="left" /></button>
          <button className="icon-btn" aria-label={`Next ${period}`} onClick={() => setPk(shiftPeriod(period, pk, 1))}><Icon name="right" /></button>
        </div>
      </header>
      {mine.length > 0 && <ul className="plain">{mine.map((g) => <Goal key={g.id} rec={g} />)}</ul>}
      <form className="add" onSubmit={(e) => {
        e.preventDefault()
        if (title.trim()) void putRec('goal', newId(), null, { title: title.trim(), period, periodKey: pk, progress: 0, track: true, done: false, at: Date.now() })
        setTitle('')
      }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={NAMES[period][1]} aria-label={NAMES[period][1]} maxLength={300} enterKeyHint="done" />
        <button className="icon-btn" aria-label="Add goal" disabled={!title.trim()}><Icon name="plus" /></button>
      </form>
    </section>
  )
}

function Goal({ rec }: { rec: LocalRec<'goal'> }) {
  const { title, progress, track, done } = rec.data
  return (
    <li className={done ? 'goal done' : 'goal'}>
      <div className="goal-top">
        <input type="checkbox" checked={done} aria-label={`Reached: ${title}`} onChange={(e) => void patchRec(rec, { done: e.target.checked })} />
        <input className="inline" key={title} defaultValue={title} aria-label="Edit goal" maxLength={300}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
          onBlur={(e) => { const t = e.target.value.trim(); if (!t) e.target.value = title; else if (t !== title) void patchRec(rec, { title: t }) }} />
        <button className="icon-btn" aria-label={`Delete: ${title}`} onClick={() => void removeRec(rec)}><Icon name="close" size={16} /></button>
      </div>
      {track && <Progress rec={rec} value={progress} label={title} />}
      <label className="switch"><input type="checkbox" role="switch" checked={track} onChange={(e) => void patchRec(rec, { track: e.target.checked })} />Track progress</label>
    </li>
  )
}

function Progress({ rec, value, label }: { rec: LocalRec<'goal'>; value: number; label: string }) {
  const [v, setV] = useState(value)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => setV(value), [value])
  useEffect(() => {
    // The browser's own "change" fires once, when the slider is let go.
    const el = input.current!
    const save = () => { const progress = Number(el.value); void patchRec(rec, { progress, done: progress === 100 }) }
    el.addEventListener('change', save)
    return () => el.removeEventListener('change', save)
  }, [rec])
  return (
    <div className="progress">
      <input ref={input} type="range" min="0" max="100" step="5" value={v} aria-label={`Progress: ${label}`} aria-valuetext={`${v}%`}
        style={{ '--v': `${v}%` } as React.CSSProperties} onChange={(e) => setV(Number(e.target.value))} />
      <output>{v}%</output>
    </div>
  )
}
