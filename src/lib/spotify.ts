import type { DataByKind } from '../../shared/types.ts'
import { createStore } from './store.ts'

type Song = DataByKind['song']
interface Tokens { access: string; refresh: string; expires: number; clientId: string }
const KEY = 'spotify'
const load = (): Tokens | null => { try { return JSON.parse(localStorage.getItem(KEY)!) } catch { return null } }
export const spotify = createStore({ connected: !!load(), error: '' })

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
const random = () => b64(crypto.getRandomValues(new Uint8Array(48)))
/** Spotify must be told this exact address, and it does not accept "localhost". */
export const redirectUri = () => `${location.origin}/`

export async function connectSpotify(clientId: string) {
  const verifier = random()
  const state = random()
  sessionStorage.setItem('spotify-login', JSON.stringify({ verifier, state, clientId }))
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  location.assign(`https://accounts.spotify.com/authorize?${new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), state,
    scope: 'user-read-recently-played', code_challenge_method: 'S256', code_challenge: challenge,
  })}`)
}
export function disconnectSpotify() { localStorage.removeItem(KEY); spotify.set({ connected: false, error: '' }) }

async function token(params: Record<string, string>, clientId: string, oldRefresh = '') {
  const res = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId, ...params }) })
  if (!res.ok) throw Object.assign(new Error('Spotify refused the connection.'), { status: res.status })
  const t = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number }
  const tokens = { access: t.access_token, refresh: t.refresh_token ?? oldRefresh, expires: Date.now() + (t.expires_in - 60) * 1000, clientId }
  localStorage.setItem(KEY, JSON.stringify(tokens))
  return tokens
}

/** Completes the connection when Spotify sends the person back here. */
export async function finishSpotify() {
  const q = new URLSearchParams(location.search)
  const login = sessionStorage.getItem('spotify-login')
  if (!q.has('state') || !login) return
  sessionStorage.removeItem('spotify-login')
  history.replaceState(null, '', '/#/settings')
  dispatchEvent(new HashChangeEvent('hashchange'))
  const { verifier, state, clientId } = JSON.parse(login) as Record<string, string>
  const code = q.get('code')
  if (q.get('state') !== state || !code) return spotify.set({ error: "Spotify wasn't connected. You can try again." })
  try {
    await token({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier }, clientId)
    spotify.set({ connected: true, error: '' })
  } catch { spotify.set({ error: "Spotify wasn't connected. You can try again." }) }
}

let refreshing: Promise<Tokens> | null = null
async function get<T>(path: string): Promise<T> {
  let t = load()
  if (!t) throw new Error('Connect Spotify in Settings first.')
  if (t.expires < Date.now()) {
    refreshing ??= token({ grant_type: 'refresh_token', refresh_token: t.refresh }, t.clientId, t.refresh).finally(() => { refreshing = null })
    try { t = await refreshing } catch (e) {
      if ((e as { status?: number }).status === 400) { disconnectSpotify(); throw new Error('Spotify was disconnected. Connect it again in Settings.') }
      throw new Error("Can't reach Spotify. Type the song in instead.")
    }
  }
  const res = await fetch(`https://api.spotify.com/v1${path}`, { headers: { authorization: `Bearer ${t.access}` } }).catch(() => null)
  if (res?.status === 403) throw new Error("Spotify hasn't approved this account for Daybook yet. Type the song in instead.")
  if (!res?.ok) throw new Error("Can't reach Spotify. Type the song in instead.")
  return res.json() as Promise<T>
}

interface Track { id: string; name: string; artists: { name: string }[]; album: { images: { url: string }[] }; external_urls: { spotify: string } }
const song = (t: Track): Song => ({
  title: t.name, artist: t.artists.map((a) => a.name).join(', '), source: 'spotify',
  ...(t.album.images.length && { art: (t.album.images[1] ?? t.album.images[0]).url }), url: t.external_urls.spotify,
})
export const searchSpotify = async (q: string) =>
  (await get<{ tracks: { items: Track[] } }>(`/search?${new URLSearchParams({ q, type: 'track', limit: '8' })}`)).tracks.items.map(song)
export async function recentSongs() {
  const { items } = await get<{ items: { track: Track }[] }>('/me/player/recently-played?limit=20')
  return [...new Map(items.map((i) => [i.track.id, i.track])).values()].slice(0, 5).map(song)
}
