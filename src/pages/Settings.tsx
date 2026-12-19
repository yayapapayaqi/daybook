import { useEffect, useState } from 'react'
import { THEMES } from '../../shared/types.ts'
import { session, signOut, unsyncedCount } from '../lib/account.ts'
import { downloadJournal } from '../lib/export.ts'
import { refreshReminder, reminders, turnOff, turnOn } from '../lib/reminders.ts'
import { FONTS, saveSettings, THEME_NAMES, type Settings as S } from '../lib/settings.ts'
import { connectSpotify, disconnectSpotify, spotify } from '../lib/spotify.ts'

export function Settings({ settings }: { settings: S }) {
  return (
    <div className="settings">
      <h1>Settings</h1>
      <Reminder settings={settings} />
      <Account />
      <Look settings={settings} />
      <Music />
      <Classic settings={settings} />
      <section>
        <h2>Put Daybook on your home screen</h2>
        <p>On a phone, open your browser's share or menu button and choose “Add to Home Screen”. On a computer, use the install button in the address bar of Chrome or Edge, or “Add to Dock” in Safari's File menu.</p>
      </section>
    </div>
  )
}

function Look({ settings }: { settings: S }) {
  const [accent, setAccent] = useState(settings.accent)
  useEffect(() => setAccent(settings.accent), [settings.accent])
  // Read after the theme has been applied, which happens in a layout effect.
  const [themeAccent, setThemeAccent] = useState('#1f6b57')
  useEffect(() => setThemeAccent(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), [settings])
  // A colour picker reports every shade passed over; save only where it settles.
  useEffect(() => {
    if (accent === settings.accent) return
    const t = setTimeout(() => void saveSettings({ accent }), 200)
    return () => clearTimeout(t)
  }, [accent, settings.accent])
  return (
    <section>
      <h2>Look</h2>
      <p className="hint">Daybook's own look takes its colours from each day's song. The others are here if you'd like a change.</p>
      <div className="themes">
        {THEMES.map((t) => (
          <button key={t} className="theme-card" data-theme={t} aria-pressed={settings.theme === t}
            onClick={() => void saveSettings({ theme: t, accent: null, font: null })}>
            <span className="theme-demo" aria-hidden="true"><b>Saturday</b><i /><i /><em /></span>
            <span className="theme-name">{THEME_NAMES[t]}</span>
          </button>
        ))}
      </div>
      <div className="row wrap">
        <label className="field">Accent colour
          <input type="color" value={accent ?? themeAccent} onChange={(e) => setAccent(e.target.value)} />
        </label>
        <label className="field">Font
          <select value={settings.font ?? ''} onChange={(e) => void saveSettings({ font: e.target.value || null })}>
            <option value="">Theme's own</option>
            {Object.entries(FONTS).map(([id, f]) => <option key={id} value={id}>{f.name}</option>)}
          </select>
        </label>
        {(settings.accent || settings.font) && <button className="btn quiet" onClick={() => void saveSettings({ accent: null, font: null })}>Use the theme's own</button>}
      </div>
    </section>
  )
}

function Classic({ settings }: { settings: S }) {
  return (
    <section>
      <h2>Plans and goals</h2>
      <p>Daybook is built around one song, one feeling and one line. If you also want a to-do list, a schedule, detailed feelings and goals, you can turn them on. Anything you added before is still kept, and is in your download either way.</p>
      <label className="switch"><input type="checkbox" role="switch" checked={!!settings.classic} onChange={(e) => void saveSettings({ classic: e.target.checked })} />Show to-dos, schedule and goals</label>
    </section>
  )
}

function Reminder({ settings }: { settings: S }) {
  const { mode } = reminders.use()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const toggle = async (on: boolean) => {
    setBusy(true)
    setMessage(on ? await turnOn(settings.reminderTime) : (await turnOff(), ''))
    setBusy(false)
  }
  return (
    <section>
      <h2>Nightly reminder</h2>
      <p className="hint">People who keep a journal going usually tie it to a time. Pick when your day winds down.</p>
      <div className="row wrap">
        <label className="switch"><input type="checkbox" role="switch" checked={mode !== 'off'} disabled={busy} onChange={(e) => void toggle(e.target.checked)} />Remind me on this device</label>
        <label className="field">Every day at
          <input type="time" required value={settings.reminderTime} onChange={(e) => {
            if (!e.target.value) return
            void saveSettings({ reminderTime: e.target.value })
            void refreshReminder(e.target.value, true)
          }} />
        </label>
      </div>
      {(message || mode === 'push') && <p className="hint" role="status">{message || "You'll get a notification even when Daybook is closed."}</p>}
    </section>
  )
}

function GoogleButton() {
  return (
    <a className="google" href="/api/google/start">
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
      Continue with Google
    </a>
  )
}

function Account() {
  const { user, expired, config, sync, message } = session.use()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [unsynced, setUnsynced] = useState(0)

  const leave = async (force: boolean) => {
    setBusy(true); setError('')
    try {
      const n = force ? 0 : await unsyncedCount()
      if (n) setUnsynced(n)
      else await signOut()
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <section>
      <h2>Your journal</h2>
      {user ? <>
        <p>Signed in as <strong>{user.email}</strong>. Your journal is kept in a private folder in your own Google Drive, and syncs to every device where you sign in.</p>
        {sync === 'full' && <p className="error" role="alert">Your Google storage is full, so new writing is only saved on this device. Free up some space in Google to sync again.</p>}
        {unsynced > 0 && (
          <div role="alert" className="stack">
            <p>{unsynced} {unsynced === 1 ? "change hasn't" : "changes haven't"} reached Google Drive yet. Signing out now deletes {unsynced === 1 ? 'it' : 'them'} for good.</p>
            <div className="row"><button className="btn" onClick={() => setUnsynced(0)}>Stay signed in</button><button className="btn quiet" disabled={busy} onClick={() => void leave(true)}>Sign out and lose them</button></div>
          </div>
        )}
      </> : <>
        <p>{expired ? 'Your Google connection ended. Sign in again to keep syncing. Your writing is still saved on this device.'
          : 'Your journal is saved on this device only. Sign in to keep a copy in your own Google Drive and use it on your other devices.'}</p>
        {message && <p className="error" role="alert">{message}</p>}
        {config && !config.google ? <p className="hint">Google sign-in hasn't been set up on this server yet.</p>
          : <><GoogleButton /><p className="hint">Daybook can only open its own folder. It can't see your other files. <a href="/privacy.html">Privacy</a></p></>}
      </>}
      <div className="row">
        <button className="btn quiet" onClick={() => void downloadJournal()}>Download my journal</button>
        {user && !unsynced && <button className="btn quiet" disabled={busy} onClick={() => void leave(false)}>Sign out</button>}
      </div>
      {user && <p className="hint">Signing out removes the journal from this device and leaves it in your Google Drive. If you disconnect Daybook from your Google account instead, Google deletes that folder, so download your journal first. <a href="/privacy.html">Privacy</a></p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}

function Music() {
  const { connected, error } = spotify.use()
  const id = session.use().config?.spotifyClientId
  return (
    <section>
      <h2>Music</h2>
      {connected ? <><p>Spotify is connected. Your recently played songs appear when you choose a song of the day.</p><button className="btn quiet" onClick={disconnectSpotify}>Disconnect Spotify</button></>
        : id ? <><p>Connect Spotify to pick from songs you've recently played.</p><button className="btn" onClick={() => void connectSpotify(id)}>Connect Spotify</button></>
        : <p>Search for any song, or paste a link from Spotify, Apple Music or YouTube. Songs you've picked before are offered first.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
