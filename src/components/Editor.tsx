import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { dayRec, putRec } from '../lib/db.ts'
import { fmt } from '../lib/dates.ts'
import { countWords } from '../lib/words.ts'
import { Icon } from './icons.tsx'

/**
 * Writing for one day. It starts as a few lines, because one line is enough;
 * "Full page" opens a quiet, full-screen page for nights with more to say.
 */
export function Editor({ date, prompt }: { date: string; prompt: string }) {
  const rec = useLiveQuery(() => dayRec('note', date), [date])
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [full, setFull] = useState(false)
  const latest = useRef<string | null>(null)
  const pending = useRef(0)
  const area = useRef<HTMLTextAreaElement>(null)

  const show = (t: string) => { latest.current = t; setText(t) }

  useEffect(() => {
    if (rec === undefined) return
    if (latest.current === null) { show(rec?.data.text ?? ''); return }
    if (pending.current || (rec?.data.text ?? '') === latest.current) return
    // Looks like another device or tab changed this day. Read it again, in case this update is simply an old one.
    void dayRec('note', date).then((r) => {
      const t = r?.data.text ?? ''
      if (!pending.current && t !== latest.current) show(t)
    })
  }, [rec, date])

  useEffect(() => {
    if (!full) return
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    addEventListener('keydown', close)
    document.documentElement.classList.add('writing')
    const el = area.current
    el?.focus()
    el?.setSelectionRange(el.value.length, el.value.length)
    return () => { removeEventListener('keydown', close); document.documentElement.classList.remove('writing') }
  }, [full])

  async function write(t: string) {
    show(t)
    pending.current++
    try { await putRec('note', `note:${date}`, date, { text: t }); setFailed(false) }
    catch { setFailed(true) }
    finally { pending.current-- }
  }

  const words = countWords(text ?? '')
  return (
    <section className={full ? 'sheet full' : 'sheet'} aria-label={full ? `Writing for ${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Your line for today'}>
      {full && (
        <header className="sheet-head">
          <span>{fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <button className="btn" onClick={() => setFull(false)}>Done</button>
        </header>
      )}
      {full && <p className="sheet-prompt">{prompt}</p>}
      <textarea ref={area} className="write" aria-label={prompt} placeholder={full ? 'Take your time.' : 'A line is enough.'}
        value={text ?? ''} readOnly={text === null} onChange={(e) => void write(e.target.value)} />
      <div className="sheet-foot">
        <p role={failed ? 'alert' : 'status'}>
          {failed ? "This isn't being saved. Your device may be out of space, so copy your text somewhere safe."
            : words ? `${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}, saved` : 'Saved as you type'}
        </p>
        {!full && <button className="btn quiet small" onClick={() => setFull(true)}><Icon name="expand" size={16} />Full page</button>}
      </div>
    </section>
  )
}
