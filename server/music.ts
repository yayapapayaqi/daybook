export interface Song { title: string; artist: string; art?: string; url?: string; source: string }
export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

interface Track { trackName?: string; artistName?: string; artworkUrl100?: string; trackViewUrl?: string }
const fromItunes = (t: Track, source: string): Song => ({
  title: t.trackName!, artist: t.artistName ?? '', art: t.artworkUrl100?.replace('100x100', '300x300'), url: t.trackViewUrl, source,
})
async function json(fetchFn: FetchFn, url: string) {
  const res = await fetchFn(url)
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`)
  return res.json()
}
const tracks = (r: { results?: Track[] }) => (r.results ?? []).filter((t) => t.trackName)

export async function searchSongs(fetchFn: FetchFn, q: string) {
  const r = await json(fetchFn, `https://itunes.apple.com/search?media=music&entity=song&limit=8&term=${encodeURIComponent(q)}`)
  return tracks(r as never).map((t) => fromItunes(t, 'search'))
}

/** Null when the link is not a song on Spotify, Apple Music or YouTube. */
export async function songFromLink(fetchFn: FetchFn, link: string): Promise<Song | null> {
  let u: URL
  try { u = new URL(link) } catch { return null }
  if (u.protocol !== 'https:') return null

  if (u.hostname === 'open.spotify.com') {
    const id = u.pathname.match(/\/track\/(\w+)$/)?.[1]
    if (!id) return null
    const url = `https://open.spotify.com/track/${id}`
    const r = (await json(fetchFn, `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`)) as { title: string; thumbnail_url?: string }
    return { title: r.title, artist: '', art: r.thumbnail_url, url, source: 'spotify' } // Spotify leaves the artist out here.
  }
  if (u.hostname === 'music.apple.com') {
    const id = u.searchParams.get('i') ?? u.pathname.match(/\/song\/(?:[^/]+\/)?(\d+)$/)?.[1]
    if (!id || !/^\d+$/.test(id)) return null
    const t = tracks((await json(fetchFn, `https://itunes.apple.com/lookup?id=${id}`)) as never)[0]
    return t ? fromItunes(t, 'apple') : null
  }
  if (['music.youtube.com', 'www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be'].includes(u.hostname)) {
    const id = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v')
    if (!id || !/^[\w-]{11}$/.test(id)) return null
    const r = (await json(fetchFn, `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)) as { title: string; author_name?: string; thumbnail_url?: string }
    return {
      title: r.title, artist: (r.author_name ?? '').replace(/ - Topic$/, ''), art: r.thumbnail_url,
      url: `https://${u.hostname === 'music.youtube.com' ? 'music' : 'www'}.youtube.com/watch?v=${id}`, source: 'youtube',
    }
  }
  return null
}
