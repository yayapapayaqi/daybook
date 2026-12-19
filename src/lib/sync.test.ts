import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import type { Rec } from '../../shared/types'
import { db, dayRec, deviceId, putRec } from './db'
import { syncOnce, type Remote } from './sync'

/** Stands in for the hidden Daybook folder in someone's Google Drive. */
function cloud() {
  const files = new Map<string, { name: string; body: string; md5: string }>()
  let n = 0
  const calls = { read: 0, write: 0 }
  const remote: Remote = {
    list: async () => [...files].map(([id, f]) => ({ id, name: f.name, md5: f.md5 })),
    read: async (id) => { calls.read++; return files.get(id)!.body },
    create: async (name, body) => { calls.write++; const id = `f${++n}`; files.set(id, { name, body, md5: `m${++n}` }); return { id, name, md5: `m${n}` } },
    update: async (id, body) => { calls.write++; const f = files.get(id)!; files.set(id, { ...f, body, md5: `m${++n}` }); return { id, name: f.name, md5: `m${n}` } },
  }
  const records = () => [...files.values()].flatMap((f) => (JSON.parse(f.body) as { records: Rec[] }).records)
  return { files, remote, calls, records }
}
const DAY = '2026-12-19'
const write = (text: string) => putRec('note', `note:${DAY}`, DAY, { text })
const here = async () => (await dayRec('note', DAY))?.data.text
const other = (text: string, vv = { laptop: 1 }, updatedAt = 1): Rec =>
  ({ id: `note:${DAY}`, kind: 'note', date: DAY, data: { text }, updatedAt, deleted: 0, vv, by: 'laptop' })
const file = (...records: Rec[]) => JSON.stringify({ format: 1, records })

beforeEach(async () => { await db.records.clear(); await db.meta.clear() })

it('saves to the cloud, then rests until something changes', async () => {
  const c = cloud()
  await write('Hello')
  expect(await syncOnce(c.remote)).toBe(0)
  expect(c.records()).toMatchObject([{ id: `note:${DAY}`, data: { text: 'Hello' } }])
  const before = { ...c.calls }
  await syncOnce(c.remote)
  expect(c.calls).toEqual(before)
})
it('only uploads the month that changed', async () => {
  const c = cloud()
  await putRec('note', 'note:2026-01-05', '2026-01-05', { text: 'January' })
  await write('December')
  await syncOnce(c.remote)
  expect(c.files.size).toBe(2)
  const writes = c.calls.write
  await write('December again')
  await syncOnce(c.remote)
  expect(c.calls.write).toBe(writes + 1)
})
it('brings the whole journal to a new device', async () => {
  const c = cloud()
  await write('Hello')
  await putRec('goal', 'g1', null, { title: 'Read', period: 'year', periodKey: '2026', progress: 10, track: true, done: false, at: 1 })
  await syncOnce(c.remote)
  await db.records.clear(); await db.meta.clear()
  await syncOnce(c.remote)
  expect(await here()).toBe('Hello')
  expect(await db.records.count()).toBe(2)
})
it('keeps both texts when two devices wrote the same day apart', async () => {
  const c = cloud()
  await c.remote.create('laptop.2026-12.json', file(other('Written on the laptop')))
  await write('Written on the phone')
  await syncOnce(c.remote)
  expect(await here()).toContain('laptop')
  expect(await here()).toContain('phone')
  expect(c.records().some((r) => JSON.stringify(r.data).includes('laptop') && JSON.stringify(r.data).includes('phone'))).toBe(true)
})
it('keeps words typed while saving is under way', async () => {
  const c = cloud()
  await write('Hello')
  const create = c.remote.create
  c.remote.create = async (n, b) => { const f = await create(n, b); await write('Hello again'); return f }
  expect(await syncOnce(c.remote)).toBe(0)
  expect(await here()).toBe('Hello again')
  expect(c.records()).toMatchObject([{ data: { text: 'Hello again' } }])
})
it('recovers when the reply to a save is lost', async () => {
  const c = cloud()
  await write('Hello world')
  const create = c.remote.create
  c.remote.create = async (n, b) => { await create(n, b); throw new Error('lost') }
  await expect(syncOnce(c.remote)).rejects.toThrow('lost')
  c.remote.create = create
  await write('Hello brave world')
  await syncOnce(c.remote)
  expect(await here()).toBe('Hello brave world')
  expect(c.files.size).toBe(1)
})
it('puts everything back if the cloud folder was deleted, including what other devices wrote', async () => {
  const c = cloud()
  await c.remote.create('laptop.2026-11.json', file({ ...other('From the laptop'), id: 'note:2026-11-02', date: '2026-11-02' }))
  await write('Mine')
  await syncOnce(c.remote)
  c.files.clear()
  await syncOnce(c.remote)
  expect(c.records().map((r) => (r.data as { text: string }).text).sort()).toEqual(['From the laptop', 'Mine'])
})
it('carries a deletion to other devices', async () => {
  const c = cloud()
  await write('Hello')
  await syncOnce(c.remote)
  const me = await deviceId()
  await c.remote.create('laptop.2026-12.json', file({ ...other('', { [me]: 1, laptop: 1 } as never), deleted: 1, data: {} as never }))
  await syncOnce(c.remote)
  expect(await dayRec('note', DAY)).toBeNull()
})
it('is not stopped by a damaged file, and never overwrites the journal with it', async () => {
  const c = cloud()
  await write('Hello')
  await c.remote.create('laptop.2026-12.json', '{"format":1,"records":[{"id":5},null')
  await c.remote.create('laptop.2026-11.json', file({ id: 'x', kind: 'nope' } as never))
  await syncOnce(c.remote)
  expect(await here()).toBe('Hello')
  expect(await db.records.count()).toBe(1)
})
