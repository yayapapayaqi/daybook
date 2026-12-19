import { db, getMeta, onEdit, setMeta } from './db.ts'
import { driveRemote, DriveError } from './drive.ts'
import { createStore } from './store.ts'
import { syncOnce } from './sync.ts'

export interface User { id: string; email: string }
interface Config { google: boolean; spotifyClientId: string | null; vapidPublicKey: string }
export const session = createStore({
  user: null as User | null,
  /** Signed in before on this device, but Google no longer accepts the connection. */
  expired: false,
  sync: 'idle' as 'idle' | 'syncing' | 'offline' | 'full' | 'error',
  /** What went wrong with the last sign-in. */
  message: '',
  config: null as Config | null,
})

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
export async function api<T>(path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method, headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch { throw new ApiError(0, "Can't reach the server. Check your connection and try again.") }
  const json = await res.json().catch(() => null)
  if (!res.ok || !json) throw new ApiError(res.status || 502, json?.error ?? 'The server had a problem. Try again in a moment.')
  return json as T
}

const locked = <T>(fn: () => Promise<T>): Promise<T> =>
  navigator.locks ? (navigator.locks.request('daybook-sync', fn) as Promise<T>) : fn()

interface Access { access: string; expiresIn: number; user: User }
let access: { token: string; until: number } | null = null
async function renew(): Promise<User> {
  const t = await api<Access>('/google/token', {})
  // Another tab may have signed in as someone else. Their Drive must never receive this journal.
  const owner = await getMeta<User>('owner')
  if (owner && owner.id !== t.user.id) throw new WrongPerson(owner, t.user)
  access = { token: t.access, until: Date.now() + (t.expiresIn - 120) * 1000 }
  return t.user
}
class WrongPerson extends Error {
  constructor(owner: User, other: User) {
    super(`This device holds the journal of ${owner.email}, and you chose ${other.email}. Sign in as ${owner.email} and sign out first, so the two journals don't mix.`)
  }
}
const drive = driveRemote(async (fresh) => {
  if (fresh || !access || access.until < Date.now()) await renew()
  return access!.token
})

export async function syncNow() {
  const { user } = session.get()
  if (!user) return
  // Signed out, or someone else signed in, from another tab: start over rather than mix two journals.
  if ((await getMeta<User>('owner'))?.id !== user.id) return location.reload()
  session.set({ sync: 'syncing' })
  try {
    await locked(() => syncOnce(drive))
    session.set({ sync: 'idle' })
  } catch (e) {
    if (e instanceof WrongPerson || (e instanceof ApiError && e.status === 401)) {
      access = null
      session.set({ user: null, expired: true, sync: 'idle', message: e instanceof WrongPerson ? e.message : session.get().message })
    } else if (e instanceof DriveError) session.set({ sync: e.reason === 'failed' ? 'error' : e.reason })
    else session.set({ sync: e instanceof ApiError && e.status === 0 ? 'offline' : 'error' })
  }
}

const RESULTS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled. Your journal is still saved on this device.',
  noaccess: "Daybook needs the Google Drive box ticked to sync. Sign in again and tick it. It can only open its own folder, not your other files.",
  failed: "Google sign-in didn't work. Please try again.",
}
/** Completes the sign-in when Google sends the person back here. */
async function finishGoogle() {
  const result = new URLSearchParams(location.search).get('google')
  if (!result) return
  history.replaceState(null, '', '/#/settings')
  if (result !== 'ok') return session.set({ message: RESULTS[result] ?? RESULTS.failed })
  try {
    const user = await renew()
    await setMeta('owner', user)
    session.set({ user, expired: false, message: '' })
  } catch (e) {
    if (e instanceof WrongPerson) await api('/google/signout', {}).catch(() => {})
    session.set({ user: null, expired: !!(await getMeta('owner')), message: (e as Error).message })
  }
}

/** Returns how many changes are still only on this device. Zero means it is safe to sign out. */
export async function unsyncedCount() {
  await syncNow()
  return db.records.where('dirty').equals(1).count()
}
export async function signOut() {
  await api('/google/signout', {})
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()
  if (sub) {
    await api('/reminder', { endpoint: sub.endpoint }, 'DELETE').catch(() => {})
    await sub.unsubscribe()
  }
  await db.transaction('rw', db.records, db.meta, async () => { await db.records.clear(); await db.meta.clear() })
  localStorage.clear()
  location.assign('/')
}

export async function startAccount() {
  api<Config>('/config').then((config) => session.set({ config })).catch(() => {})
  const owner = await getMeta<User>('owner')
  if (owner) session.set({ user: owner })
  await finishGoogle()
  void syncNow()

  let timer: ReturnType<typeof setTimeout> | undefined
  onEdit(() => { clearTimeout(timer); timer = setTimeout(syncNow, 2500) })
  addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => void syncNow())
  setInterval(() => { if (!document.hidden) void syncNow() }, 30_000)
  void navigator.storage?.persist?.()
}
