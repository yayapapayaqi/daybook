import { KINDS, type LocalRec, type Rec } from '../../shared/types.ts'
import { db, deviceId, getMeta } from './db.ts'
import { reconcile } from './merge.ts'

/**
 * Each device writes only its own files, one per month, and reads everyone else's.
 * Two devices can therefore never overwrite each other, even when they save at the same moment.
 */
export interface RemoteFile { id: string; name: string; md5: string }
export interface Remote {
  list(): Promise<RemoteFile[]>
  read(id: string): Promise<string>
  create(name: string, body: string): Promise<RemoteFile>
  update(id: string, body: string): Promise<RemoteFile>
}
type Seen = Record<string, { name: string; md5: string }>

const month = (r: Pick<Rec, 'date'>) => r.date?.slice(0, 7) ?? 'general'
const fileName = (r: Rec) => `${r.by}.${month(r)}.json`

const valid = (r: Rec | null) =>
  !!r && typeof r === 'object' && typeof r.id === 'string' && KINDS.includes(r.kind) && typeof r.by === 'string'
  && (r.date === null || /^\d{4}-\d{2}-\d{2}$/.test(r.date)) && Number.isFinite(r.updatedAt)
  && !!r.data && typeof r.data === 'object' && !!r.vv && typeof r.vv === 'object' && Object.values(r.vv).every(Number.isSafeInteger)
/** Null when the file as a whole can't be read; it is then tried again next time. */
function parse(body: string): Rec[] | null {
  try {
    const f = JSON.parse(body) as { format: number; records: Rec[] }
    return f.format === 1 && Array.isArray(f.records) ? f.records.filter(valid) : null
  } catch { return null }
}
const pack = (recs: LocalRec[]) => JSON.stringify({ format: 1, records: recs.map(({ dirty: _, ...r }) => r) })

async function inBatches<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>) {
  const out: R[] = []
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))))
  return out
}

/** Brings this device and the cloud into step. Safe to interrupt anywhere. Returns how many changes are still only here. */
export async function syncOnce(remote: Remote): Promise<number> {
  const device = await deviceId()
  let left = 0
  for (let round = 0; round < 5; round++) {
    const files = await remote.list()
    const seen = (await getMeta<Seen>('files')) ?? {}
    const changed = files.filter((f) => seen[f.id]?.md5 !== f.md5)
    const contents = await inBatches(changed, 6, async (f) => ({ f, recs: parse(await remote.read(f.id)) }))

    await db.transaction('rw', db.records, db.meta, async () => {
      const now: Seen = Object.fromEntries(files.filter((f) => seen[f.id]?.md5 === f.md5).map((f) => [f.id, { name: f.name, md5: f.md5 }]))
      for (const { f, recs } of contents) {
        if (!recs) continue
        now[f.id] = { name: f.name, md5: f.md5 }
        for (const r of recs) {
          const l = await db.records.get(r.id)
          const next = reconcile(l, r, device)
          if (next !== l) await db.records.put(next)
        }
      }
      // A file that has vanished held records nobody else may have. Whoever notices saves them again.
      const present = new Set(files.map((f) => f.name))
      const gone = new Set(Object.values(seen).map((s) => s.name).filter((n) => !present.has(n)))
      if (gone.size) await db.records.filter((r) => gone.has(fileName(r))).modify({ by: device, dirty: 1 })
      await db.meta.put({ key: 'files', value: now })
    })

    const months = new Set((await db.records.where('dirty').equals(1).toArray()).map(month))
    for (const m of months) {
      const recs = await db.records.filter((r) => r.by === device && month(r) === m).toArray()
      const name = `${device}.${m}.json`
      const old = files.find((f) => f.name === name)
      const saved = old ? await remote.update(old.id, pack(recs)) : await remote.create(name, pack(recs))
      await db.transaction('rw', db.records, db.meta, async () => {
        for (const r of recs) {
          const l = await db.records.get(r.id)
          // Edited again while uploading: stays marked, and goes up in the next round.
          if (l?.dirty && l.by === device && l.vv[device] === r.vv[device] && l.updatedAt === r.updatedAt) await db.records.put({ ...l, dirty: 0 })
        }
        const s = (await getMeta<Seen>('files')) ?? {}
        await db.meta.put({ key: 'files', value: { ...s, [saved.id]: { name, md5: saved.md5 } } })
      })
    }
    left = await db.records.where('dirty').equals(1).count()
    if (!left) return 0
  }
  return left
}
