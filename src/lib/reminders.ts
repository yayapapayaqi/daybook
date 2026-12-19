import { useEffect, useState } from 'react'
import { api, session } from './account.ts'
import { today } from './dates.ts'
import { createStore } from './store.ts'

type Mode = 'off' | 'push' | 'open'
/** push: notified even when closed. open: only a message inside the page. */
export const reminders = createStore({ mode: (localStorage.getItem('reminder') ?? 'off') as Mode })
const setMode = (mode: Mode) => { localStorage.setItem('reminder', mode); reminders.set({ mode }) }

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const send = (sub: PushSubscription, time: string, everywhere: boolean) =>
  api('/reminder', { subscription: sub.toJSON(), time, tz: tz(), everywhere })

const current = async () => (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription() ?? null

/** Returns a message when the reminder can only appear while Daybook is open. */
export async function turnOn(time: string): Promise<string> {
  if (!('Notification' in window) || !('PushManager' in window) || !(await navigator.serviceWorker?.getRegistration())) {
    setMode('open')
    return "This browser can't notify you while Daybook is closed, so you'll see the reminder when it's open. On an iPhone or iPad, add Daybook to your Home Screen first."
  }
  if ((await Notification.requestPermission()) !== 'granted') {
    setMode('open')
    return "Notifications are blocked for Daybook, so you'll only see the reminder while it's open. You can allow them in your browser's settings for this site."
  }
  try {
    const { vapidPublicKey } = session.get().config ?? (await api<{ vapidPublicKey: string }>('/config'))
    const reg = await navigator.serviceWorker.ready
    const sub = (await reg.pushManager.getSubscription())
      ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidPublicKey }))
    await send(sub, time, false)
    setMode('push')
    return ''
  } catch {
    setMode('open')
    return "Notifications couldn't be set up right now, so you'll see the reminder while Daybook is open. Turn it off and on to try again."
  }
}
export async function turnOff() {
  setMode('off')
  const sub = await current()
  if (!sub) return
  await api('/reminder', { endpoint: sub.endpoint }, 'DELETE').catch(() => {})
  await sub.unsubscribe()
}
/** Keeps the server in step with this device's time and time zone, e.g. after travelling. */
export async function refreshReminder(time: string, everywhere = false) {
  if (reminders.get().mode !== 'push') return
  const sub = await current()
  if (sub) await send(sub, time, everywhere).catch(() => {})
  else setMode('off')
}

export function useInAppReminder(time: string | undefined) {
  const { mode } = reminders.use()
  const [due, setDue] = useState(false)
  useEffect(() => {
    if (mode !== 'open' || !time) { setDue(false); return }
    const check = () => {
      const now = new Date()
      const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      setDue(clock >= time && localStorage.getItem('reminded') !== today())
    }
    check()
    const timer = setInterval(check, 20_000)
    return () => clearInterval(timer)
  }, [mode, time])
  return { due, dismiss: () => { localStorage.setItem('reminded', today()); setDue(false) } }
}
