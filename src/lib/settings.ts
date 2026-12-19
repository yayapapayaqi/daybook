import { useLiveQuery } from 'dexie-react-hooks'
import type { DataByKind, LocalRec, Theme } from '../../shared/types.ts'
import { onAccent } from './color.ts'
import { db, putRec } from './db.ts'

export type Settings = DataByKind['settings']
export const DEFAULTS: Settings = { theme: 'modern', accent: null, font: null, reminderTime: '21:00', classic: false }

export const THEME_NAMES: Record<Theme, string> = {
  modern: 'Daybook', aesthetic: 'Aesthetic', pastel: 'Pastel', noir: 'Noir et blanc',
  pixel: 'Pixel', vintage: 'Vintage', futuristic: 'Futuristic',
}
export const FONTS: Record<string, { name: string; css: string }> = {
  sans: { name: 'Clean', css: "Hanken, system-ui, sans-serif" },
  serif: { name: 'Bookish', css: "Newsreader, Georgia, serif" },
  round: { name: 'Rounded', css: "Nunito, system-ui, sans-serif" },
  type: { name: 'Typewriter', css: "CourierPrime, 'Courier New', monospace" },
  hand: { name: 'Handwritten', css: "Caveat, cursive" },
}

const read = async () => (await db.records.get('settings')) as LocalRec<'settings'> | undefined
export const useSettings = (): Settings | undefined =>
  useLiveQuery(async () => ({ ...DEFAULTS, ...(await read())?.data }), [])
export async function saveSettings(patch: Partial<Settings>) {
  await putRec('settings', 'settings', null, { ...DEFAULTS, ...(await read())?.data, ...patch })
}

export function applyLook(s: Settings) {
  const root = document.documentElement
  const font = s.font && FONTS[s.font]
  const vars: Record<string, string> = {
    ...(s.accent && { '--accent': s.accent, '--on-accent': onAccent(s.accent) }),
    ...(font && { '--font-body': font.css, '--font-write': font.css, ...(s.font === 'hand' && { '--write-size': '1.6rem' }) }),
  }
  root.dataset.theme = s.theme
  root.style.cssText = Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')
  // index.html reads this before the first paint, so the theme never flashes.
  localStorage.setItem('look', JSON.stringify({ theme: s.theme, css: root.style.cssText }))
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg)
}
