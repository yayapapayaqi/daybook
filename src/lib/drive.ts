import type { Remote, RemoteFile } from './sync.ts'

export class DriveError extends Error {
  reason: 'offline' | 'full' | 'failed'
  constructor(reason: DriveError['reason'], message = reason as string) { super(message); this.reason = reason }
}
interface DriveFile { id: string; name: string; md5Checksum: string }
const API = 'https://www.googleapis.com'
const FIELDS = 'id,name,md5Checksum'
const tidy = (f: DriveFile): RemoteFile => ({ id: f.id, name: f.name, md5: f.md5Checksum })

/** Daybook's hidden folder in the person's own Google Drive. `token(true)` asks for fresh access. */
export function driveRemote(token: (fresh: boolean) => Promise<string>, fetchFn: (url: string, init?: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Remote {
  async function call(path: string, init: RequestInit = {}) {
    for (const fresh of [false, true]) {
      const access = await token(fresh)
      const res = await fetchFn(API + path, { ...init, headers: { ...init.headers, authorization: `Bearer ${access}` } })
        .catch(() => { throw new DriveError('offline') })
      if (res.ok) return res
      if (res.status === 401 && !fresh) continue
      const detail = await res.text().catch(() => '')
      throw new DriveError(detail.includes('storageQuotaExceeded') ? 'full' : 'failed', `Google Drive answered ${res.status}`)
    }
    throw new DriveError('failed')
  }
  return {
    async list() {
      const out: RemoteFile[] = []
      let page = ''
      do {
        const q = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: `nextPageToken,files(${FIELDS})`, ...(page && { pageToken: page }) })
        const r = (await (await call(`/drive/v3/files?${q}`)).json()) as { files: DriveFile[]; nextPageToken?: string }
        out.push(...r.files.map(tidy))
        page = r.nextPageToken ?? ''
      } while (page)
      return out
    },
    read: async (id) => (await call(`/drive/v3/files/${id}?alt=media`)).text(),
    async create(name, body) {
      const edge = `daybook-${crypto.randomUUID()}`
      const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' })
      const part = (s: string) => `--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${s}\r\n`
      const res = await call(`/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`, {
        method: 'POST', headers: { 'content-type': `multipart/related; boundary=${edge}` }, body: `${part(meta)}${part(body)}--${edge}--`,
      })
      return tidy((await res.json()) as DriveFile)
    },
    async update(id, body) {
      const res = await call(`/upload/drive/v3/files/${id}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body })
      return tidy((await res.json()) as DriveFile)
    },
  }
}
