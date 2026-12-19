import { useEffect, useLayoutEffect, useState } from 'react'
import { Icon, type IconName } from './components/icons.tsx'
import { session } from './lib/account.ts'
import { isKey, today } from './lib/dates.ts'
import { refreshReminder, useInAppReminder } from './lib/reminders.ts'
import { go, useRoute } from './lib/route.ts'
import { applyLook, useSettings } from './lib/settings.ts'
import { Calendar, type View } from './pages/Calendar.tsx'
import { Goals } from './pages/Goals.tsx'
import { Mosaic } from './pages/Mosaic.tsx'
import { Recap } from './pages/Recap.tsx'
import { Review } from './pages/Review.tsx'
import { Settings } from './pages/Settings.tsx'
import { Today } from './pages/Today.tsx'

const NAV: [string, string, IconName][] = [
  ['day', 'Tonight', 'tonight'], ['mosaic', 'Mosaic', 'mosaic'], ['review', 'Recaps', 'review'], ['settings', 'Settings', 'settings'],
]
const CLASSIC: [string, string, IconName] = ['goals', 'Goals', 'goals']
const isMonth = (s?: string) => !!s && /^\d{4}-\d{2}$/.test(s)
const isYear = (s?: string) => !!s && /^\d{4}$/.test(s)

function SyncState() {
  const { user, expired, sync } = session.use()
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const f = () => setOnline(navigator.onLine)
    addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  const text = expired ? 'Sign in again to sync' : !user ? 'Saved on this device'
    : !online || sync === 'offline' ? 'Offline, saved here' : sync === 'full' ? 'Google storage is full' : sync === 'error' ? 'Sync paused' : 'Synced'
  const warn = expired || sync === 'full' || sync === 'error'
  return <a className={warn ? 'sync-state warn' : 'sync-state'} href="#/settings"><i aria-hidden="true" />{text}</a>
}

export function App() {
  const [page = '', a, b] = useRoute()
  const settings = useSettings()
  const reminder = useInAppReminder(settings?.reminderTime)

  useLayoutEffect(() => { if (settings) applyLook(settings) }, [settings])
  useEffect(() => { if (settings?.reminderTime) void refreshReminder(settings.reminderTime) }, [settings?.reminderTime])
  // The date goes into the address, so a page left open past midnight keeps the day being written about.
  useEffect(() => {
    if (!page || (page === 'day' && !(a && isKey(a)))) go(`day/${today()}`, true)
    else if (page === 'review' && !a) go(`review/month/${today().slice(0, 7)}`, true)
    else if (page === 'mosaic' && !isMonth(a) && !isYear(a)) go(`mosaic/${today().slice(0, 7)}`, true)
  }, [page, a])
  const nav = settings?.classic ? [...NAV.slice(0, 3), CLASSIC, NAV[3]] : NAV

  return (
    <div className="app">
      <header className="top">
        <a className="wordmark" href="#/day"><span className="mark" aria-hidden="true" />Daybook</a>
        <nav aria-label="Main">
          {nav.map(([id, label, icon]) => (
            <a key={id} href={`#/${id}`} aria-current={page === id || (id === 'mosaic' && page === 'calendar') ? 'page' : undefined}>
              <Icon name={icon} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <SyncState />
      </header>
      {reminder.due && (
        <div className="notice" role="status">
          <span>Tonight's sleeve is still empty. One song, one feeling, one line.</span>
          <a className="btn" href="#/day" onClick={reminder.dismiss}>Keep tonight</a>
          <button className="btn quiet" onClick={reminder.dismiss}>Not now</button>
        </div>
      )}
      <main>
        {page === 'day' && a && isKey(a) && <Today key={a} date={a} />}
        {page === 'mosaic' && (isMonth(a) ? <Mosaic month={a} /> : isYear(a) ? <Mosaic year={Number(a)} /> : null)}
        {page === 'calendar' && <Calendar view={(['day', 'week', 'month'].includes(a) ? a : 'month') as View} date={b && isKey(b) ? b : today()} />}
        {page === 'goals' && <Goals />}
        {page === 'review' && (a === 'week' ? <Recap key={b} span="week" date={b && isKey(b) ? b : today()} />
          : a === 'month' ? <Recap key={b} span="month" date={isMonth(b) ? `${b}-01` : today()} />
          : isYear(a) ? <Review key={a} year={Number(a)} /> : null)}
        {page === 'settings' && settings && <Settings settings={settings} />}
      </main>
    </div>
  )
}
