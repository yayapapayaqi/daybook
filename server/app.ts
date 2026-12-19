import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import type { Db } from './db.ts'
import { googleRoutes, ownerOf, type GoogleKeys } from './google.ts'
import { searchSongs, songFromLink, type FetchFn } from './music.ts'
import { removeDevice, saveDevice } from './reminders.ts'

interface Options { db: Db; secret: Buffer; google?: GoogleKeys; publicUrl?: string; spotifyClientId?: string; vapidPublicKey?: string; fetchFn?: FetchFn }

function limiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>()
  return (key: string) => {
    const now = Date.now()
    if (hits.size > 10_000) hits.clear()
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
    hits.set(key, [...recent, now])
    return recent.length < max
  }
}

export function createApp({ db, secret, google, publicUrl, spotifyClientId, vapidPublicKey = '', fetchFn = (u, init) => fetch(u, { ...init, signal: AbortSignal.timeout(8000) }) }: Options) {
  const app = new Hono()
  const musicAllowed = limiter(200, 10 * 60_000)

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], imgSrc: ["'self'", 'https:', 'data:'], styleSrc: ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'", 'https://accounts.spotify.com', 'https://api.spotify.com', 'https://www.googleapis.com'],
      frameAncestors: ["'none'"], objectSrc: ["'none'"], baseUri: ["'self'"],
    },
    crossOriginResourcePolicy: 'same-origin', referrerPolicy: 'no-referrer',
  }))
  app.use('/api/*', bodyLimit({ maxSize: 20_000, onError: (c) => c.json({ error: 'That is too large to save.' }, 413) }))
  app.use('/api/*', async (c, next) => {
    const origin = c.req.header('origin')
    if (c.req.method !== 'GET') {
      if (origin && URL.parse(origin)?.host !== (c.req.header('host') ?? new URL(c.req.url).host)) return c.json({ error: 'Not allowed.' }, 403)
      if (!c.req.header('content-type')?.startsWith('application/json')) return c.json({ error: 'Not allowed.' }, 415)
    }
    c.header('cache-control', 'no-store')
    await next()
  })
  app.onError((e, c) => { console.error(e); return c.json({ error: 'The server had a problem. Try again in a moment.' }, 500) })

  // Untyped on purpose: every route checks the fields it uses.
  const body = (c: Context): Promise<any> => c.req.json().catch(() => null)

  app.get('/api/config', (c) => c.json({ spotifyClientId: spotifyClientId ?? null, google: !!google, vapidPublicKey }))

  googleRoutes(app, { google, secret, publicUrl, fetchFn })

  app.post('/api/reminder', async (c) =>
    saveDevice(db, ownerOf(c, secret), await body(c)) ? c.json({ ok: true }) : c.json({ error: 'This reminder could not be set.' }, 400))
  app.delete('/api/reminder', async (c) => {
    const b = await body(c)
    if (typeof b?.endpoint === 'string') removeDevice(db, b.endpoint)
    return c.json({ ok: true })
  })

  app.get('/api/music/:what{search|link}', async (c) => {
    if (!musicAllowed('all')) return c.json({ error: 'Song search is busy. Try again in a few minutes.' }, 429)
    try {
      if (c.req.param('what') === 'search') {
        const q = (c.req.query('q') ?? '').trim().slice(0, 100)
        return c.json(q ? await searchSongs(fetchFn, q) : [])
      }
      const song = await songFromLink(fetchFn, (c.req.query('url') ?? '').slice(0, 500))
      return song ? c.json(song) : c.json({ error: "That isn't a song link from Spotify, Apple Music or YouTube." }, 400)
    } catch (e) {
      console.error('Music lookup failed:', (e as Error).message)
      return c.json({ error: "Song lookup isn't answering. Type the song in instead." }, 502)
    }
  })
  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404))
  return app
}
