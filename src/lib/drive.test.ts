import { expect, it, vi } from 'vitest'
import { driveRemote, DriveError } from './drive'

it('renews access once when Google says it ran out', async () => {
  const tokens = ['old', 'new']
  const token = vi.fn(async (fresh: boolean) => (fresh ? tokens[1] : tokens[0]))
  const fetchFn = vi.fn(async (_u: string, i?: RequestInit) =>
    (i!.headers as Record<string, string>).authorization === 'Bearer new' ? Response.json({ files: [] }) : new Response('', { status: 401 }))
  expect(await driveRemote(token, fetchFn).list()).toEqual([])
  expect(token).toHaveBeenCalledTimes(2)
})
it('reads every page of a long file list', async () => {
  const fetchFn = vi.fn(async (u: string) => {
    const page = new URL(u).searchParams.get('pageToken')
    return Response.json(page ? { files: [{ id: '2', name: 'b', md5Checksum: 'y' }] } : { files: [{ id: '1', name: 'a', md5Checksum: 'x' }], nextPageToken: 'p2' })
  })
  expect(await driveRemote(async () => 't', fetchFn).list()).toEqual([{ id: '1', name: 'a', md5: 'x' }, { id: '2', name: 'b', md5: 'y' }])
})
it('says when Drive is full, and when the connection is down', async () => {
  const full = async () => Response.json({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, { status: 403 })
  await expect(driveRemote(async () => 't', full).create('a', '{}')).rejects.toMatchObject({ reason: 'full' })
  const down = async () => { throw new TypeError('network') }
  await expect(driveRemote(async () => 't', down).list()).rejects.toBeInstanceOf(DriveError)
  await expect(driveRemote(async () => 't', down).list()).rejects.toMatchObject({ reason: 'offline' })
})
it('creates files inside Daybook\'s hidden folder', async () => {
  const fetchFn = vi.fn(async (_u: string, _i?: RequestInit) => Response.json({ id: '9', name: 'a.json', md5Checksum: 'z' }))
  expect(await driveRemote(async () => 't', fetchFn).create('a.json', '{"text":"今天"}')).toEqual({ id: '9', name: 'a.json', md5: 'z' })
  const body = String(fetchFn.mock.calls[0][1]!.body)
  expect(body).toContain('"parents":["appDataFolder"]')
  expect(body).toContain('今天')
})
