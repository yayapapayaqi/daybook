import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { startAccount } from './lib/account.ts'
import { finishSpotify } from './lib/spotify.ts'
import './styles/fonts.css'
import './styles/themes.css'
import './styles/app.css'

void finishSpotify()
void startAccount()
if (import.meta.env.PROD) void navigator.serviceWorker?.register('/sw.js')
createRoot(document.getElementById('root')!).render(<App />)
