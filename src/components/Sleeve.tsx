import type { DataByKind, Feel } from '../../shared/types.ts'
import { onAccent } from '../lib/color.ts'
import { fmt } from '../lib/dates.ts'
import { feelColour } from '../lib/feel.ts'
import { dayColour, firstLine } from '../lib/recap.ts'

type Song = DataByKind['song']

/**
 * A day drawn as a record sleeve: its song's cover, or its colour, with the date set over it.
 * This is Daybook's one recognisable object. It appears on Tonight, in the mosaic and on share cards.
 */
export function Sleeve({ date, song, feel, text = '', empty }: { date: string; song?: Song; feel?: Feel; text?: string; empty?: string }) {
  const colour = dayColour(song, feel)
  const line = firstLine(text, 90)
  if (!colour) {
    return (
      <div className="sleeve-stage">
      <figure className="sleeve blank" aria-label={`${fmt(date, { weekday: 'long', day: 'numeric', month: 'long' })}, nothing kept yet`}>
        <span className="sleeve-day">{Number(date.slice(8))}</span>
        <figcaption>{empty ?? 'Tonight’s sleeve is still empty.'}</figcaption>
      </figure>
      </div>
    )
  }
  return (
    <div className={song ? 'sleeve-stage playing' : 'sleeve-stage'} style={{ '--tint': colour, '--on-tint': onAccent(colour) } as React.CSSProperties}>
    {song && <span className="record" aria-hidden="true" />}
    <figure className={song?.art ? 'sleeve has-art' : 'sleeve'}>
      {song?.art && <img src={song.art.replace('300x300', '600x600')} alt="" referrerPolicy="no-referrer" />}
      <span className="sleeve-day" aria-hidden="true">{Number(date.slice(8))}</span>
      <figcaption>
        {feel && <span className="sleeve-feel"><i style={{ background: feelColour(feel) }} />{feel.word}</span>}
        {song && <strong>{song.title}</strong>}
        {song?.artist && <span>{song.artist}</span>}
        {line && <q>{line}</q>}
      </figcaption>
    </figure>
    </div>
  )
}

/** A small square for the mosaic: the cover if there is one, else the day's colour. */
export function Tile({ date, song, feel, remembered, future, current, label, showNumber = true }: {
  date: string; song?: Song; feel?: Feel; remembered: boolean; future?: boolean; current?: boolean; label?: string; showNumber?: boolean
}) {
  const colour = dayColour(song, feel)
  const cls = ['tile', !remembered && 'missed', future && 'future', current && 'current'].filter(Boolean).join(' ')
  return (
    <span className={cls} style={colour ? { '--tint': colour, '--on-tint': onAccent(colour) } as React.CSSProperties : undefined} aria-label={label}>
      {song?.art && <img src={song.art} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.remove() }} />}
      {showNumber && <b>{Number(date.slice(8))}</b>}
    </span>
  )
}
