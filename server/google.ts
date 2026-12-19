import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import type { Context, Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { FetchFn } from './music.ts'

/** Lets Daybook use one hidden folder of its own. It can't see anything else in the person's Drive. */
const DRIVE = 'https://www.googleapis.com/auth/drive.appdata'
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const COOKIE = 'daybook'
const LOGIN_COOKIE = 'daybook-login'
const HALF_YEAR = 180 * 24 * 3600

export interface GoogleKeys { clientId: string; clientSecret: string }
interface Session { id: string; email: string; refresh: string }
interface Options { google?: GoogleKeys; secret: Buffer; publicUrl?: string; fetchFn: FetchFn }

// The long-lived Google key lives only in the person's own browser, locked so that only this server can use it.
function seal(secret: Buffer, value: unknown) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', secret, iv)
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')
}
function unseal<T>(secret: Buffer, sealed: string | undefined): T | null {
  if (!sealed) return null
  try {
    const b = Buffer.from(sealed, 'base64url')
    const d = createDecipheriv('aes-256-gcm', secret, b.subarray(0, 12), { authTagLength: 16 })
    d.setAuthTag(b.subarray(12, 28))
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as T
  } catch { return null }
}

const isHttps = (c: Context) => c.req.header('x-forwarded-proto') === 'https' || c.req.url.startsWith('https:')

/** A scrambled label for the signed-in person, so their devices can share a reminder time. */
export function ownerOf(c: Context, secret: Buffer) {
  const s = unseal<Session>(secret, getCookie(c, COOKIE))
  return s && createHmac('sha256', secret).update(s.id).digest('hex')
}

export function googleRoutes(app: Hono, { google, secret, publicUrl, fetchFn }: Options) {
  const redirectUri = (c: Context) => {
    const base = publicUrl ?? `${isHttps(c) ? 'https' : 'http'}://${c.req.header('host') ?? new URL(c.req.url).host}`
    return `${base.replace(/\/+$/, '')}/api/google/callback`
  }
  const ask = (params: Record<string, string>) => fetchFn(TOKEN_URL, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: google!.clientId, client_secret: google!.clientSecret, ...params }).toString(),
  })
  const keepSession = (c: Context, s: Session) =>
    setCookie(c, COOKIE, seal(secret, s), { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: HALF_YEAR, secure: isHttps(c) })
  const back = (c: Context, result: 'ok' | 'failed' | 'cancelled' | 'noaccess') => c.redirect(`/?google=${result}#/settings`)

  app.get('/api/google/start', (c) => {
    if (!google) return back(c, 'failed')
    const state = randomBytes(24).toString('base64url')
    const verifier = randomBytes(48).toString('base64url')
    setCookie(c, LOGIN_COOKIE, seal(secret, { state, verifier }), { httpOnly: true, sameSite: 'Lax', path: '/api/google', maxAge: 900, secure: isHttps(c) })
    return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: google.clientId, redirect_uri: redirectUri(c), response_type: 'code', scope: `openid email ${DRIVE}`,
      access_type: 'offline', prompt: 'consent select_account', state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    })}`)
  })

  app.get('/api/google/callback', async (c) => {
    const login = unseal<{ state: string; verifier: string }>(secret, getCookie(c, LOGIN_COOKIE))
    deleteCookie(c, LOGIN_COOKIE, { path: '/api/google' })
    if (!google || !login || c.req.query('state') !== login.state) return back(c, 'failed')
    const code = c.req.query('code')
    if (!code) return back(c, c.req.query('error') === 'access_denied' ? 'cancelled' : 'failed')
    try {
      const res = await ask({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(c), code_verifier: login.verifier })
      if (!res.ok) throw new Error(`Google answered ${res.status}`)
      const t = (await res.json()) as { refresh_token?: string; scope?: string; id_token?: string }
      if (!t.scope?.split(' ').includes(DRIVE)) return back(c, 'noaccess')
      // Straight from Google over HTTPS, so the signature needs no separate check.
      const who = JSON.parse(Buffer.from(t.id_token!.split('.')[1], 'base64url').toString('utf8')) as { sub: string; email: string }
      if (!t.refresh_token || !who.sub) throw new Error('Google left something out')
      keepSession(c, { id: who.sub, email: who.email, refresh: t.refresh_token })
      return back(c, 'ok')
    } catch (e) {
      console.error('Google sign-in failed:', (e as Error).message)
      return back(c, 'failed')
    }
  })

  app.post('/api/google/token', async (c) => {
    const s = unseal<Session>(secret, getCookie(c, COOKIE))
    if (!google || !s) return c.json({ error: 'Sign in with Google to sync.' }, 401)
    const res = await ask({ grant_type: 'refresh_token', refresh_token: s.refresh }).catch(() => null)
    const t = (await res?.json().catch(() => null)) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string } | null
    if (t?.error === 'invalid_grant') {
      deleteCookie(c, COOKIE, { path: '/' })
      return c.json({ error: 'Your Google connection ended. Sign in again to keep syncing.' }, 401)
    }
    if (!res?.ok || !t?.access_token) return c.json({ error: "Google isn't answering. Daybook will try again." }, 502)
    keepSession(c, { ...s, refresh: t.refresh_token ?? s.refresh }) // Starts the six months afresh.
    return c.json({ access: t.access_token, expiresIn: t.expires_in ?? 3000, user: { id: s.id, email: s.email } })
  })

  app.post('/api/google/signout', (c) => { deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true }) })
}
