import { randomBytes } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.ts'
import { openDb } from './db.ts'
import { sendDue } from './reminders.ts'

type App = ReturnType<typeof createApp>
const post = (app: App, path: string, body: unknown, cookie = '', headers = {}) =>
  app.request(`http://localhost${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', cookie, ...headers } })

const DRIVE = 'https://www.googleapis.com/auth/drive.appdata'
const idToken = (sub: string) => `x.${Buffer.from(JSON.stringify({ sub, email: `${sub}@example.com` })).toString('base64url')}.x`
/** Answers the way Google's token address does. */
function fakeGoogle() {
  const g = { scope: `openid email ${DRIVE}`, revoked: false, down: false, sent: [] as URLSearchParams[] }
  const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => {
    const p = new URLSearchParams(String(init?.body))
    g.sent.push(p)
    if (g.down) return new Response('oops', { status: 503 })
    if (p.get('grant_type') === 'authorization_code')
      return Response.json({ access_token: 'access-1', refresh_token: `refresh-${p.get('code')}`, expires_in: 3599, scope: g.scope, id_token: idToken(p.get('code')!) })
    return g.revoked ? Response.json({ error: 'invalid_grant' }, { status: 400 }) : Response.json({ access_token: `for-${p.get('refresh_token')}`, expires_in: 3599 })
  })
  return { g, fetchFn }
}

const secret = randomBytes(32)
const google = { clientId: 'the-id', clientSecret: 'the-secret' }
let sql: ReturnType<typeof openDb>
let app: App
let fake: ReturnType<typeof fakeGoogle>
beforeEach(() => {
  sql = openDb(':memory:')
  fake = fakeGoogle()
  app = createApp({ db: sql, secret, google, fetchFn: fake.fetchFn })
})

async function begin(a = app) {
  const res = await a.request('http://localhost/api/google/start')
  return { to: new URL(res.headers.get('location')!), cookie: res.headers.get('set-cookie')!.split(';')[0] }
}
/** Goes through sign-in and returns the cookie the browser would keep. */
async function person(a: App, name: string) {
  const { to, cookie } = await begin(a)
  const res = await a.request(`http://localhost/api/google/callback?code=${name}&state=${to.searchParams.get('state')}`, { headers: { cookie } })
  const kept = res.headers.getSetCookie().find((c) => c.startsWith('daybook='))
  return { where: res.headers.get('location'), header: kept ?? '', cookie: kept?.split(';')[0] ?? '' }
}

describe('Google sign-in', () => {
  it('asks only for Daybook\'s own folder, and comes back to this site', async () => {
    const { to } = await begin()
    expect(to.origin).toBe('https://accounts.google.com')
    expect(to.searchParams.get('scope')).toBe(`openid email ${DRIVE}`)
    expect(to.searchParams.get('redirect_uri')).toBe('http://localhost/api/google/callback')
    expect(to.searchParams.get('access_type')).toBe('offline')
    expect(to.searchParams.get('code_challenge_method')).toBe('S256')
  })
  it('uses the public address when one is set', async () => {
    const { to } = await begin(createApp({ db: sql, secret, google, publicUrl: 'https://journal.example.com/' }))
    expect(to.searchParams.get('redirect_uri')).toBe('https://journal.example.com/api/google/callback')
  })
  it('signs in, then hands out short-lived access without another click', async () => {
    const a = await person(app, 'ann')
    expect(a.where).toBe('/?google=ok#/settings')
    expect(a.header).toContain('HttpOnly')
    const res = await post(app, '/api/google/token', {}, a.cookie)
    expect(await res.json()).toEqual({ access: 'for-refresh-ann', expiresIn: 3599, user: { id: 'ann', email: 'ann@example.com' } })
  })
  it('keeps no trace of the person on the server, and hides the key in the cookie', async () => {
    const a = await person(app, 'ann')
    expect(decodeURIComponent(a.cookie)).not.toContain('refresh-ann')
    expect(JSON.stringify(sql.prepare('SELECT * FROM devices').all()) + JSON.stringify(sql.prepare('SELECT * FROM config').all())).not.toContain('ann')
  })
  it('refuses a return trip it did not start', async () => {
    const { to, cookie } = await begin()
    const go = (state: string, c: string) => app.request(`http://localhost/api/google/callback?code=ann&state=${state}`, { headers: { cookie: c } })
    expect((await go('wrong', cookie)).headers.get('location')).toBe('/?google=failed#/settings')
    expect((await go(to.searchParams.get('state')!, '')).headers.get('location')).toBe('/?google=failed#/settings')
    expect(fake.fetchFn).not.toHaveBeenCalled()
  })
  it('explains when the Drive box was left unticked, or the person backed out', async () => {
    fake.g.scope = 'openid email'
    expect(await person(app, 'ann')).toMatchObject({ where: '/?google=noaccess#/settings', cookie: '' })
    const { to, cookie } = await begin()
    const res = await app.request(`http://localhost/api/google/callback?error=access_denied&state=${to.searchParams.get('state')}`, { headers: { cookie } })
    expect(res.headers.get('location')).toBe('/?google=cancelled#/settings')
  })
  it('tells an ended connection apart from Google being down', async () => {
    const a = await person(app, 'ann')
    fake.g.down = true
    expect((await post(app, '/api/google/token', {}, a.cookie)).status).toBe(502)
    fake.g.down = false
    fake.g.revoked = true
    const res = await post(app, '/api/google/token', {}, a.cookie)
    expect(res.status).toBe(401)
    expect(res.headers.get('set-cookie')).toContain('Max-Age=0')
  })
  it('rejects missing and tampered cookies, and other sites', async () => {
    const a = await person(app, 'ann')
    expect((await post(app, '/api/google/token', {})).status).toBe(401)
    const i = a.cookie.length - 8
    const bent = a.cookie.slice(0, i) + (a.cookie[i] === 'A' ? 'B' : 'A') + a.cookie.slice(i + 1)
    expect((await post(app, '/api/google/token', {}, bent)).status).toBe(401)
    expect((await post(app, '/api/google/token', {}, a.cookie, { origin: 'https://evil.example' })).status).toBe(403)
  })
  it('works without Google set up', async () => {
    const plain = createApp({ db: sql, secret })
    expect(await (await plain.request('/api/config')).json()).toMatchObject({ google: false })
    expect((await plain.request('/api/google/start')).headers.get('location')).toBe('/?google=failed#/settings')
  })
})

describe('reminders', () => {
  const sub = (n = 1) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'p', auth: 'a' } })
  const at = (iso: string) => new Date(iso)
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); return () => vi.useRealTimers() })

  it('sends once a day at the time chosen, in the device\'s time zone', async () => {
    vi.setSystemTime(at('2026-12-19T01:00:00Z')) // 09:00 in Singapore
    expect((await post(app, '/api/reminder', { subscription: sub(), time: '21:00', tz: 'Asia/Singapore' })).status).toBe(200)
    const send = vi.fn(async () => {})
    await sendDue(sql, send, at('2026-12-19T12:59:30Z'))
    expect(send).toHaveBeenCalledTimes(0)
    await sendDue(sql, send, at('2026-12-19T13:00:10Z'))
    await sendDue(sql, send, at('2026-12-19T13:00:40Z'))
    expect(send).toHaveBeenCalledTimes(1)
    await sendDue(sql, send, at('2026-12-20T13:00:10Z'))
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('waits for tomorrow when today\'s time has already passed', async () => {
    vi.setSystemTime(at('2026-12-19T21:30:00Z'))
    await post(app, '/api/reminder', { subscription: sub(), time: '21:00', tz: 'UTC' })
    const send = vi.fn(async () => {})
    await sendDue(sql, send, at('2026-12-19T21:31:00Z'))
    expect(send).not.toHaveBeenCalled()
  })
  it('moves every device of an account to a new time', async () => {
    vi.setSystemTime(at('2026-12-19T08:00:00Z'))
    const a = await person(app, 'ann')
    await post(app, '/api/reminder', { subscription: sub(1), time: '21:00', tz: 'UTC' }, a.cookie)
    await post(app, '/api/reminder', { subscription: sub(2), time: '10:00', tz: 'UTC', everywhere: true }, a.cookie)
    const send = vi.fn(async () => {})
    await sendDue(sql, send, at('2026-12-19T10:00:00Z'))
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('forgets devices that are gone', async () => {
    vi.setSystemTime(at('2026-12-19T08:00:00Z'))
    await post(app, '/api/reminder', { subscription: sub(), time: '09:00', tz: 'UTC' })
    const send = vi.fn(async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }) })
    await sendDue(sql, send, at('2026-12-19T09:00:00Z'))
    await sendDue(sql, send, at('2026-12-20T09:00:00Z'))
    expect(send).toHaveBeenCalledTimes(1)
  })
  it('only talks to real push services', async () => {
    for (const endpoint of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://evil.example/fcm.googleapis.com'])
      expect((await post(app, '/api/reminder', { subscription: { ...sub(), endpoint }, time: '09:00', tz: 'UTC' })).status).toBe(400)
    expect((await post(app, '/api/reminder', { subscription: sub(), time: '25:00', tz: 'UTC' })).status).toBe(400)
    expect((await post(app, '/api/reminder', { subscription: sub(), time: '09:00', tz: 'Mars/Base' })).status).toBe(400)
  })
})

describe('music', () => {
  const reply = (body: unknown) => vi.fn(async (_url: string) => new Response(JSON.stringify(body)))
  it('searches for songs', async () => {
    const fetchFn = reply({ results: [{ trackName: 'Pink Moon', artistName: 'Nick Drake', artworkUrl100: 'https://a/100x100bb.jpg', trackViewUrl: 'https://music.apple.com/x' }] })
    const m = createApp({ db: sql, secret, fetchFn })
    const res = await m.request('/api/music/search?q=pink%20moon')
    expect(await res.json()).toEqual([{ title: 'Pink Moon', artist: 'Nick Drake', art: 'https://a/300x300bb.jpg', url: 'https://music.apple.com/x', source: 'search' }])
  })
  it('reads links from the three music services and nowhere else', async () => {
    const fetchFn = reply({ title: 'A song', author_name: 'A band - Topic', thumbnail_url: 'https://i/x.jpg' })
    const m = createApp({ db: sql, secret, fetchFn })
    const get = (u: string) => m.request(`/api/music/link?url=${encodeURIComponent(u)}`)
    expect(await (await get('https://music.youtube.com/watch?v=abcdefghijk')).json()).toMatchObject({ title: 'A song', artist: 'A band', source: 'youtube' })
    expect((await get('https://open.spotify.com/track/123')).status).toBe(200)
    const calls = fetchFn.mock.calls.length
    expect((await get('http://169.254.169.254/latest')).status).toBe(400)
    expect((await get('https://open.spotify.com.evil.example/track/1')).status).toBe(400)
    expect(fetchFn.mock.calls.length).toBe(calls)
  })
})
