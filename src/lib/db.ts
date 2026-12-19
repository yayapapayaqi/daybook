import Dexie, { type EntityTable } from 'dexie'
import type { DataByKind, Kind, LocalRec } from '../../shared/types.ts'

export const newId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

class JournalDB extends Dexie {
  records!: EntityTable<LocalRec, 'id'>
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>
  constructor() {
    super('daybook')
    const tables = { records: 'id, kind, date, [kind+date], dirty', meta: 'key' }
    this.version(1).stores(tables)
    // Version 2 moved from syncing with a server to syncing with the person's own cloud.
    this.version(2).stores(tables).upgrade(async (tx) => {
      const device = newId()
      await tx.table('meta').clear()
      await tx.table('meta').put({ key: 'device', value: device })
      await tx.table('records').toCollection().modify((r) => {
        delete r.baseRev
        delete r.sent
        Object.assign(r, { vv: { [device]: 1 }, by: device, dirty: 1 })
      })
    })
  }
}
export const db = new JournalDB()

type Listener = () => void
const listeners = new Set<Listener>()
/** Called after every edit made on this device. */
export const onEdit = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Names this copy of the app, so edits from different devices can be told apart. */
export async function deviceId() {
  return db.transaction('rw', db.meta, async () => {
    const known = (await db.meta.get('device'))?.value as string | undefined
    if (known) return known
    const id = newId()
    await db.meta.put({ key: 'device', value: id })
    return id
  })
}

export async function putRec<K extends Kind>(kind: K, id: string, date: string | null, data: DataByKind[K], deleted: 0 | 1 = 0) {
  await db.transaction('rw', db.records, db.meta, async () => {
    const device = await deviceId()
    const old = await db.records.get(id)
    await db.records.put({
      id, kind, date, data, deleted, dirty: 1, by: device,
      vv: { ...old?.vv, [device]: (old?.vv[device] ?? 0) + 1 },
      updatedAt: Math.max(Date.now(), (old?.updatedAt ?? 0) + 1),
    })
  })
  listeners.forEach((f) => f())
}
export async function patchRec<K extends Kind>(rec: LocalRec<K>, patch: Partial<DataByKind[K]>, date = rec.date) {
  const current = ((await db.records.get(rec.id)) as LocalRec<K> | undefined) ?? rec
  await putRec(rec.kind, rec.id, date, { ...current.data, ...patch })
}
export const removeRec = (rec: LocalRec) => putRec(rec.kind, rec.id, rec.date, {} as never, 1)

export async function getMeta<T>(key: string) {
  return (await db.meta.get(key))?.value as T | undefined
}
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value })

export const live = <K extends Kind>(recs: LocalRec[]) => recs.filter((r) => !r.deleted) as unknown as LocalRec<K>[]
export const byKind = async <K extends Kind>(kind: K) => live<K>(await db.records.where('kind').equals(kind).toArray())
export const byDay = async <K extends Kind>(kind: K, date: string) =>
  live<K>(await db.records.where('[kind+date]').equals([kind, date]).toArray())
export const dayRec = async <K extends 'note' | 'mood' | 'song'>(kind: K, date: string) => {
  const r = await db.records.get(`${kind}:${date}`)
  return (r && !r.deleted ? r : null) as LocalRec<K> | null
}
