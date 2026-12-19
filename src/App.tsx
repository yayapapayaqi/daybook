import { useEffect, useLayoutEffect, useState } from 'react'
import { Icon, type IconName } from './components/icons.tsx'
import { session } from './lib/account.ts'
import { isKey, today } from './lib/dates.ts'
import { refreshReminder, useInAppReminder } from './lib/reminders.ts'
import { go, useRoute } from './lib/route.ts'
import { applyLook, useSettings } from './lib/settings.ts'
import { Calendar, type View } from './pages/Calendar.tsx'
import { Goals } from './pages/Goals.tsx'
import { Review } from './pages/Review.tsx'
import { Settings } from './pages/Settings.tsx'
import { Today } from './pages/Today.tsx'

const NAV: [string, string, IconName][] = [
  ['day', 'Today', 'write'], ['calendar', 'Calendar', 'calendar'], ['goals', 'Goals', 'goals'],
  ['review', 'Year in review', 'review'], ['settings', 'Settings', 'settings'],
]

function SyncState() {
  const { user, expired, sync } = session.use()
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const f = () => setOnline(navigator.onLine)
    addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  const text = expired ? 'Sign in again to sync' : !user ? 'On this device only'
    : !online || sync === 'offline' ? 'Offline, saved here' : sync === 'full' ? 'Google storage is full' : sync === 'error' ? 'Sync paused' : 'Synced'
  return <a className="sync-state" href="#/settings">{text}</a>
}

export function App() {
  const [page = '', a, b] = useRoute()
  const settings = useSettings()
  const reminder = useInAppReminder(settings?.reminderTime)

  useLayoutEffect(() => { if (settings) applyLook(settings) }, [settings])
  useEffect(() => { if (settings?.reminderTime) void refreshReminder(settings.reminderTime) }, [settings?.reminderTime])
  // The date goes into the address, so a page left open past midnight keeps the day being written about.
  useEffect(() => { if (!page || (page === 'day' && !(a && isKey(a)))) go(`day/${today()}`, true) }, [page, a])

  return (
    <div className="app">
      <header className="top">
        <a className="wordmark" href="#/day">Daybook</a>
        <nav aria-label="Main">
          {NAV.map(([id, label, icon]) => (
            <a key={id} href={`#/${id}`} aria-current={page === id ? 'page' : undefined}>
              <Icon name={icon} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <SyncState />
      </header>
      {reminder.due && (
        <div className="notice" role="status">
          <span>It's time to write about your day.</span>
          <a className="btn" href="#/day" onClick={reminder.dismiss}>Open today</a>
          <button className="btn quiet" onClick={reminder.dismiss}>Not now</button>
        </div>
      )}
      <main>
        {page === 'day' && a && isKey(a) && <Today key={a} date={a} />}
        {page === 'calendar' && <Calendar view={(['day', 'week', 'month'].includes(a) ? a : 'month') as View} date={b && isKey(b) ? b : today()} />}
        {page === 'goals' && <Goals />}
        {page === 'review' && <Review key={a} year={/^\d{4}$/.test(a ?? '') ? Number(a) : Number(today().slice(0, 4))} />}
        {page === 'settings' && settings && <Settings settings={settings} />}
      </main>
    </div>
  )
}
