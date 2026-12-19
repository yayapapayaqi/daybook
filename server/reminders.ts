import type { Db } from './db.ts'

export interface Device { endpoint: string; keys: string; owner: string | null; time: string; tz: string; last_sent: string | null }
export type SendPush = (device: Device) => Promise<unknown>

const PUSH_HOSTS = /^(fcm\.googleapis\.com|.+\.push\.services\.mozilla\.com|.+\.push\.apple\.com|.+\.notify\.windows\.com)$/
/** After an outage, a reminder this many minutes late is still worth sending. */
const GRACE = 120

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
function localNow(tz: string, now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now).map((x) => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }
}

interface Body { subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }; time?: unknown; tz?: unknown; everywhere?: unknown }
export function saveDevice(db: Db, owner: string | null, body: Body | null) {
  const { subscription: s, time, tz } = body ?? {}
  if (typeof s?.endpoint !== 'string' || typeof s.keys?.p256dh !== 'string' || typeof s.keys.auth !== 'string') return false
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || typeof tz !== 'string') return false
  try {
    const url = new URL(s.endpoint)
    if (url.protocol !== 'https:' || url.port || !PUSH_HOSTS.test(url.hostname)) return false
    localNow(tz, new Date())
  } catch { return false }
  const setTime = (d: Pick<Device, 'endpoint' | 'tz' | 'last_sent' | 'time'>) => {
    if (d.time === time) return
    const now = localNow(d.tz, new Date())
    db.prepare('UPDATE devices SET time = ?, last_sent = ? WHERE endpoint = ?')
      .run(time, now.min > minutes(time) ? now.date : d.last_sent === now.date ? d.last_sent : null, d.endpoint)
  }
  db.prepare(`INSERT INTO devices (endpoint, keys, owner, time, tz) VALUES (?, ?, ?, '', ?)
    ON CONFLICT (endpoint) DO UPDATE SET keys = excluded.keys, owner = excluded.owner, tz = excluded.tz`)
    .run(s.endpoint, JSON.stringify({ p256dh: s.keys.p256dh, auth: s.keys.auth }), owner, tz)
  const mine = db.prepare('SELECT * FROM devices WHERE endpoint = ?').get(s.endpoint) as unknown as Device
  setTime(mine)
  if (owner && body?.everywhere === true)
    (db.prepare('SELECT * FROM devices WHERE owner = ?').all(owner) as unknown as Device[]).forEach(setTime)
  return true
}
export const removeDevice = (db: Db, endpoint: string) => db.prepare('DELETE FROM devices WHERE endpoint = ?').run(endpoint)

export async function sendDue(db: Db, send: SendPush, now = new Date()) {
  const devices = db.prepare('SELECT * FROM devices').all() as unknown as Device[]
  await Promise.all(devices.map(async (d) => {
    const local = localNow(d.tz, now)
    const late = local.min - minutes(d.time)
    if (d.last_sent === local.date || late < 0 || late > GRACE) return
    db.prepare('UPDATE devices SET last_sent = ? WHERE endpoint = ?').run(local.date, d.endpoint)
    try { await send(d) } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) removeDevice(db, d.endpoint)
      else console.error('Reminder not delivered:', status ?? (e as Error).message)
    }
  }))
}
