import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import type { DataByKind } from '../../shared/types.ts'
import { api } from '../lib/account.ts'
import { byKind, dayRec, putRec } from '../lib/db.ts'
import { recentSongs, searchSpotify, spotify } from '../lib/spotify.ts'
import { hashTint, tintFromImage } from '../lib/tint.ts'
import { Icon } from './icons.tsx'

type Song = DataByKind['song']
const LINK_NAMES: Record<string, string> = { spotify: 'Open in Spotify', apple: 'Open in Apple Music', search: 'Open in Apple Music', youtube: 'Open on YouTube' }

/** A song's cover. Songs without one get a square in their own colour, so lists never look like a row of blanks. */
export const Art = ({ src, song }: { src?: string; song?: { title: string; artist: string; tint?: string } }) =>
  src ? <img className="art" src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />
    : <span className="art" style={song ? { background: song.tint ?? hashTint(`${song.title}|${song.artist}`), color: '#fffc' } : undefined}><Icon name="note" /></span>

/** Saves the song straight away, then adds the colour of its cover once that has been read. */
export async function saveSong(date: string, s: Song) {
  const id = `song:${date}`
  await putRec('song', id, date, s)
  const tint = s.art && !s.tint ? await tintFromImage(s.art) : null
  if (!tint) return
  const now = await dayRec('song', date)
  // Only if the same song is still there: the person may have changed it while the picture loaded.
  if (now && now.data.title === s.title && now.data.art === s.art) await putRec('song', id, date, { ...now.data, tint })
}
export const removeSong = (date: string) => putRec('song', `song:${date}`, date, {} as Song, 1)
export const songLink = (s: Song) => (s.url && LINK_NAMES[s.source] ? { href: s.url, label: LINK_NAMES[s.source] } : null)

export function Picker({ onPick, onCancel, onRemove, autoFocus }: { onPick: (s: Song) => void; onCancel?: () => void; onRemove?: () => void; autoFocus?: boolean }) {
  const connected = spotify.use().connected
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Song[] | null>(null)
  const [recent, setRecent] = useState<Song[]>([])
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState<{ title: string; artist: string } | null>(null)

  useEffect(() => { if (connected) recentSongs().then(setRecent, () => setRecent([])); else setRecent([]) }, [connected])
  // Songs chosen on other days, newest first, so a song that's still on repeat is one tap away.
  const mine = useLiveQuery(async () => {
    const seen = new Set<string>()
    return (await byKind('song')).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).map((r) => r.data)
      .filter((s) => { const k = `${s.title}|${s.artist}`.toLowerCase(); return !seen.has(k) && !!seen.add(k) }).slice(0, 4)
  }, []) ?? []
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
        if (!songs.length) setMessage('Nothing found. Try fewer words, or type it in yourself.')
      } catch (e) {
        if (current) { setFound(null); setMessage(`${(e as Error).message.replace(/ Check your connection and try again\.$/, '')} You can still type the song in yourself.`) }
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
  const list = found ?? (q ? [] : recent.length ? recent : mine)
  return (
    <div className="stack picker">
      <input type="search" className="song-search" autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a song, or paste a link" aria-label="Search for a song, or paste a link" enterKeyHint="search" />
      {!q && list.length > 0 && <p className="hint">{recent.length ? 'Recently played on Spotify' : 'Still on repeat?'}</p>}
      {list.length > 0 && (
        <ul className="plain results">
          {list.map((s, i) => (
            <li key={i}><button onClick={() => pick(s)}><Art src={s.art} song={s} /><span className="song-text"><strong>{s.title}</strong><span>{s.artist}</span></span></button></li>
          ))}
        </ul>
      )}
      {message && <p className="hint" role="status">{message}</p>}
      <div className="row">
        <button className="btn quiet" onClick={() => setManual({ title: /^https?:/.test(q) ? '' : q, artist: '' })}>Type it in</button>
        {onCancel && <button className="btn quiet" onClick={onCancel}>Keep the song I had</button>}
        {onRemove && <button className="btn quiet" onClick={onRemove}>Remove</button>}
      </div>
    </div>
  )
}
