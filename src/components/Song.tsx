import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import type { DataByKind } from '../../shared/types.ts'
import { api } from '../lib/account.ts'
import { dayRec, putRec } from '../lib/db.ts'
import { recentSongs, searchSpotify, spotify } from '../lib/spotify.ts'
import { Icon } from './icons.tsx'

type Song = DataByKind['song']
const LINK_NAMES: Record<string, string> = { spotify: 'Open in Spotify', apple: 'Open in Apple Music', search: 'Open in Apple Music', youtube: 'Open on YouTube' }

export const Art = ({ src }: { src?: string }) =>
  src ? <img className="art" src={src} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="art"><Icon name="note" /></span>

export function Song({ date }: { date: string }) {
  const rec = useLiveQuery(() => dayRec('song', date), [date])
  const [changing, setChanging] = useState(false)
  const save = async (s: Song) => { await putRec('song', `song:${date}`, date, s); setChanging(false) }
  const s = rec?.data
  return (
    <section className="block">
      <h2>Song of the day</h2>
      {s && !changing ? (
        <div className="song">
          <Art src={s.art} />
          <div className="song-text"><strong>{s.title}</strong><span>{s.artist}</span>
            {s.url && LINK_NAMES[s.source] && <a href={s.url} target="_blank" rel="noreferrer">{LINK_NAMES[s.source]}</a>}
          </div>
          <button className="btn quiet" onClick={() => setChanging(true)}>Change</button>
        </div>
      ) : rec !== undefined && <Picker onPick={save} onCancel={s ? () => setChanging(false) : undefined}
            onRemove={s ? () => { void putRec('song', `song:${date}`, date, {} as Song, 1); setChanging(false) } : undefined} />}
    </section>
  )
}

function Picker({ onPick, onCancel, onRemove }: { onPick: (s: Song) => void; onCancel?: () => void; onRemove?: () => void }) {
  const connected = spotify.use().connected
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Song[] | null>(null)
  const [recent, setRecent] = useState<Song[]>([])
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState<{ title: string; artist: string } | null>(null)

  useEffect(() => { if (connected) recentSongs().then(setRecent, () => setRecent([])); else setRecent([]) }, [connected])
  useEffect(() => {
    const query = q.trim()
    setMessage('')
    if (!query) { setFound(null); return }
    let current = true
    const timer = setTimeout(async () => {
      try {
        const songs = /^https?:\/\//.test(query) ? [await api<Song>(`/music/link?url=${encodeURIComponent(query)}`)]
          : connected ? await searchSpotify(query) : await api<Song[]>(`/music/search?q=${encodeURIComponent(query)}`)
        if (!current) return
        setFound(songs)
        if (!songs.length) setMessage('No songs found. Try fewer words, or type it in yourself.')
      } catch (e) {
        if (current) { setFound(null); setMessage((e as Error).message) }
      }
    }, 350)
    return () => { current = false; clearTimeout(timer) }
  }, [q, connected])

  // Spotify links don't say who the artist is, so ask rather than save a gap.
  const pick = (s: Song) => s.artist || s.source !== 'spotify' ? onPick(s) : setNeedsArtist(s)
  const [needsArtist, setNeedsArtist] = useState<Song | null>(null)
  const [artist, setArtist] = useState('')

  if (needsArtist) return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onPick({ ...needsArtist, artist: artist.trim() }) }}>
      <p className="hint">Who is “{needsArtist.title}” by?</p>
      <input autoFocus value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Artist" aria-label="Artist" maxLength={200} />
      <div className="row"><button className="btn">Save song</button><button type="button" className="btn quiet" onClick={() => setNeedsArtist(null)}>Back</button></div>
    </form>
  )
  if (manual) return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (manual.title.trim()) onPick({ title: manual.title.trim(), artist: manual.artist.trim(), source: 'manual' }) }}>
      <input autoFocus value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} placeholder="Song title" aria-label="Song title" maxLength={200} />
      <input value={manual.artist} onChange={(e) => setManual({ ...manual, artist: e.target.value })} placeholder="Artist" aria-label="Artist" maxLength={200} />
      <div className="row"><button className="btn" disabled={!manual.title.trim()}>Save song</button><button type="button" className="btn quiet" onClick={() => setManual(null)}>Back to search</button></div>
    </form>
  )
  const list = found ?? (q ? [] : recent)
  return (
    <div className="stack">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, or paste a song link" aria-label="Search for a song, or paste a link" />
      {!q && recent.length > 0 && <p className="hint">Recently played on Spotify</p>}
      {list.length > 0 && (
        <ul className="plain results">
          {list.map((s, i) => (
            <li key={i}><button onClick={() => pick(s)}><Art src={s.art} /><span className="song-text"><strong>{s.title}</strong><span>{s.artist}</span></span></button></li>
          ))}
        </ul>
      )}
      {message && <p className="hint" role="status">{message}</p>}
      <div className="row">
        <button className="btn quiet" onClick={() => setManual({ title: /^https?:/.test(q) ? '' : q, artist: '' })}>Type it in yourself</button>
        {onCancel && <button className="btn quiet" onClick={onCancel}>Keep this song</button>}
        {onRemove && <button className="btn quiet" onClick={onRemove}>Remove</button>}
      </div>
    </div>
  )
}
