export const EMOTIONS = ['joy', 'sadness', 'anger', 'fear', 'disgust'] as const
export type Emotion = (typeof EMOTIONS)[number]

export const THEMES = ['modern', 'aesthetic', 'pastel', 'noir', 'pixel', 'vintage', 'futuristic'] as const
export type Theme = (typeof THEMES)[number]

export type Period = 'week' | 'month' | 'year'

/** A place on the feelings pad: x runs unpleasant (0) to pleasant (4), y runs calm (0) to energised (4). */
export interface Feel { x: number; y: number; word: string }

export interface DataByKind {
  note: { text: string }
  mood: Partial<Record<Emotion, number>> & { feel?: Feel }
  /** tint is a colour taken from the album art, so a day can be drawn without loading the picture. */
  song: { title: string; artist: string; art?: string; url?: string; source: string; tint?: string }
  todo: { text: string; done: boolean; at: number }
  event: { title: string; start: string | null; end: string | null }
  goal: { title: string; period: Period; periodKey: string; progress: number; track: boolean; done: boolean; at: number }
  settings: { theme: Theme; accent: string | null; font: string | null; reminderTime: string; classic?: boolean }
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
