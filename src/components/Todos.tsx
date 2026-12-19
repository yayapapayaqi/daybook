import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import type { LocalRec } from '../../shared/types.ts'
import { byDay, newId, patchRec, putRec, removeRec } from '../lib/db.ts'
import { Icon } from './icons.tsx'

function Todo({ rec }: { rec: LocalRec<'todo'> }) {
  return (
    <li className={rec.data.done ? 'todo done' : 'todo'}>
      <input type="checkbox" checked={rec.data.done} aria-label={`Done: ${rec.data.text}`} onChange={(e) => void patchRec(rec, { done: e.target.checked })} />
      <input className="inline" key={rec.data.text} defaultValue={rec.data.text} aria-label="Edit to-do" maxLength={500}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }}
        onBlur={(e) => {
          const t = e.target.value.trim()
          if (!t) e.target.value = rec.data.text
          else if (t !== rec.data.text) void patchRec(rec, { text: t })
        }} />
      <button className="icon-btn" aria-label={`Delete: ${rec.data.text}`} onClick={() => void removeRec(rec)}><Icon name="close" size={16} /></button>
    </li>
  )
}

export function Todos({ date }: { date: string }) {
  const todos = useLiveQuery(() => byDay('todo', date), [date])
  const [text, setText] = useState('')
  const sorted = todos?.toSorted((a, b) => Number(a.data.done) - Number(b.data.done) || a.data.at - b.data.at)
  return (
    <section className="block">
      <h2>To do</h2>
      {!!sorted?.length && <ul className="plain">{sorted.map((t) => <Todo key={t.id} rec={t} />)}</ul>}
      <form className="add" onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) void putRec('todo', newId(), date, { text: text.trim(), done: false, at: Date.now() })
        setText('')
      }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a to-do" aria-label="Add a to-do" maxLength={500} enterKeyHint="done" />
        <button className="icon-btn" aria-label="Add to-do" disabled={!text.trim()}><Icon name="plus" /></button>
      </form>
    </section>
  )
}
