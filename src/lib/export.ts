import { EMOTIONS, type DataByKind, type Kind, type LocalRec } from '../../shared/types.ts'
import { fmt, periodLabel, today } from './dates.ts'
import { db } from './db.ts'

const box = (done: boolean) => (done ? '[x]' : '[ ]')
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

/** The whole journal as plain text that any app can open. */
export function journalAsText(recs: LocalRec[]) {
  const kept = recs.filter((r) => !r.deleted)
  const of = <K extends Kind>(kind: K, date: string | null) => kept.filter((r) => r.kind === kind && r.date === date).map((r) => r.data as DataByKind[K])
  const out = ['# My journal']
  for (const d of [...new Set(kept.flatMap((r) => r.date ?? []))].sort()) {
    const text = of('note', d)[0]?.text.trim()
    const mood = of('mood', d)[0]
    const felt = [mood?.feel && `Felt ${mood.feel.word}`, ...EMOTIONS.filter((e) => mood?.[e]).map((e) => `${capital(e)} ${mood![e]}`)].filter(Boolean).join(', ')
    const song = of('song', d)[0]
    const events = of('event', d).sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''))
    const todos = of('todo', d).sort((a, b) => a.at - b.at)
    if (!text && !felt && !song && !events.length && !todos.length) continue
    out.push(`## ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`)
    if (text) out.push(text)
    if (felt) out.push(`Feeling: ${felt}`)
    if (song) out.push(`Song: ${song.title}${song.artist ? ` by ${song.artist}` : ''}`)
    if (events.length) out.push(events.map((e) => `- ${e.start ? `${e.start}${e.end ? `–${e.end}` : ''}` : 'All day'} ${e.title}`).join('\n'))
    if (todos.length) out.push(todos.map((t) => `- ${box(t.done)} ${t.text}`).join('\n'))
  }
  const goals = of('goal', null).sort((a, b) => a.periodKey.localeCompare(b.periodKey))
  if (goals.length) out.push('## Goals', goals.map((g) => `- ${box(g.done)} ${g.title} (${periodLabel(g.period, g.periodKey)})${g.track ? `, ${g.progress}%` : ''}`).join('\n'))
  return out.join('\n\n') + '\n'
}

export async function downloadJournal() {
  const url = URL.createObjectURL(new Blob([journalAsText(await db.records.toArray())], { type: 'text/markdown;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: `daybook-${today()}.md` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
