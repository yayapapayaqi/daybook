export const EMOTIONS = ['joy', 'sadness', 'anger', 'fear', 'disgust'] as const
export type Emotion = (typeof EMOTIONS)[number]

export const THEMES = ['modern', 'aesthetic', 'pastel', 'noir', 'pixel', 'vintage', 'futuristic'] as const
export type Theme = (typeof THEMES)[number]

export type Period = 'week' | 'month' | 'year'

export interface DataByKind {
  note: { text: string }
  mood: Partial<Record<Emotion, number>>
  song: { title: string; artist: string; art?: string; url?: string; source: string }
  todo: { text: string; done: boolean; at: number }
  event: { title: string; start: string | null; end: string | null }
  goal: { title: string; period: Period; periodKey: string; progress: number; track: boolean; done: boolean; at: number }
  settings: { theme: Theme; accent: string | null; font: string | null; reminderTime: string }
}
export type Kind = keyof DataByKind
export const KINDS: Kind[] = ['note', 'mood', 'song', 'todo', 'event', 'goal', 'settings']

/** How many edits each device has made to a record. Comparing two of these tells which copy is newer, or that both changed. */
export type Versions = Record<string, number>

/** The shape saved to the person's own cloud storage. */
export interface Rec<K extends Kind = Kind> {
  id: string
  kind: K
  date: string | null
  data: DataByKind[K]
  updatedAt: number
  deleted: 0 | 1
  vv: Versions
  /** The device that made this version, and whose file in the cloud holds it. */
  by: string
}
/** What the device stores. Dirty means this version isn't in the cloud yet. */
export interface LocalRec<K extends Kind = Kind> extends Rec<K> { dirty: 0 | 1 }
