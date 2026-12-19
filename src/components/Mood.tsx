import { useLiveQuery } from 'dexie-react-hooks'
import { EMOTIONS, type Emotion } from '../../shared/types.ts'
import { dayRec, putRec } from '../lib/db.ts'
import { Face } from './icons.tsx'

export const EMOTION_NAMES: Record<Emotion, string> = { joy: 'Joy', sadness: 'Sadness', anger: 'Anger', fear: 'Fear', disgust: 'Disgust' }

export function Mood({ date }: { date: string }) {
  const rec = useLiveQuery(() => dayRec('mood', date), [date])
  async function rate(e: Emotion, n: number) {
    const mood = { ...(await dayRec('mood', date))?.data }
    if (mood[e] === n) delete mood[e]
    else mood[e] = n
    await putRec('mood', `mood:${date}`, date, mood)
  }
  return (
    <section className="block">
      <h2>Feelings in detail</h2>
      {EMOTIONS.map((e) => {
        const value = rec?.data[e] ?? 0
        return (
          <div className="mood" key={e} role="group" aria-label={EMOTION_NAMES[e]}>
            <span className={value ? 'mood-name rated' : 'mood-name'}><Face emotion={e} />{EMOTION_NAMES[e]}</span>
            <span className="scale">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} className={n <= value ? 'on' : ''} aria-pressed={n === value}
                  aria-label={`${EMOTION_NAMES[e]} ${n} of 5`} title={n === value ? 'Choose again to clear' : undefined}
                  onClick={() => void rate(e, n)}>{n}</button>
              ))}
            </span>
          </div>
        )
      })}
    </section>
  )
}
