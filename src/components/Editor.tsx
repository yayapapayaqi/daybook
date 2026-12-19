import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { dayRec, putRec } from '../lib/db.ts'
import { today } from '../lib/dates.ts'
import { countWords } from '../lib/words.ts'

export function Editor({ date }: { date: string }) {
  const rec = useLiveQuery(() => dayRec('note', date), [date])
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const latest = useRef<string | null>(null)
  const pending = useRef(0)
  const area = useRef<HTMLTextAreaElement>(null)

  const show = (t: string) => { latest.current = t; setText(t) }

  useEffect(() => {
    if (rec === undefined) return
    if (latest.current === null) {
      show(rec?.data.text ?? '')
      if (!rec?.data.text && date === today() && matchMedia('(pointer: fine)').matches) area.current?.focus()
      return
    }
    if (pending.current || (rec?.data.text ?? '') === latest.current) return
    // Looks like another device or tab changed this day. Read it again, in case this update is simply an old one.
    void dayRec('note', date).then((r) => {
      const t = r?.data.text ?? ''
      if (!pending.current && t !== latest.current) show(t)
    })
  }, [rec, date])

  async function write(t: string) {
    show(t)
    pending.current++
    try { await putRec('note', `note:${date}`, date, { text: t }); setFailed(false) }
    catch { setFailed(true) }
    finally { pending.current-- }
  }

  const words = countWords(text ?? '')
  return (
    <section className="sheet" aria-label="Reflection">
      <textarea ref={area} className="write" aria-label="Your reflection" placeholder="What stayed with you today?"
        value={text ?? ''} readOnly={text === null} onChange={(e) => void write(e.target.value)} />
      <p className="sheet-foot" role={failed ? 'alert' : undefined}>
        {failed ? "This isn't being saved. Your device may be out of space, so copy your text somewhere safe."
          : words ? `${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}, saved` : 'Saves as you write'}
      </p>
    </section>
  )
}
