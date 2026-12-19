import type { LocalRec, Rec, Versions } from '../../shared/types.ts'

type Order = 'same' | 'older' | 'newer' | 'apart'
/** How a relates to b. "apart" means each has an edit the other hasn't seen. */
export function compare(a: Versions, b: Versions): Order {
  let older = false
  let newer = false
  for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if ((a[d] ?? 0) < (b[d] ?? 0)) older = true
    if ((a[d] ?? 0) > (b[d] ?? 0)) newer = true
  }
  return older && newer ? 'apart' : older ? 'older' : newer ? 'newer' : 'same'
}
const join = (a: Versions, b: Versions): Versions => {
  const out = { ...a }
  for (const [d, n] of Object.entries(b)) out[d] = Math.max(out[d] ?? 0, n)
  return out
}

/** A fixed order every device agrees on, for choosing between two copies. */
const isLater = (a: Rec, b: Rec) => {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt
  return JSON.stringify(a.data) > JSON.stringify(b.data)
}

function joinTexts(older: string, newer: string) {
  if (older.includes(newer)) return older
  if (newer.includes(older)) return newer
  // Keep what they share once, up to the last whole sentence, then both endings.
  let shared = 0
  while (older[shared] === newer[shared]) shared++
  while (shared && !/[.!?。！？\n]\s*$/.test(older.slice(Math.max(0, shared - 3), shared))) shared--
  return `${older.trimEnd()}\n\n· · ·\n\n${newer.slice(shared).trimStart()}`
}

/** Combines this device's copy with one from the cloud. Reflections are never dropped; otherwise the latest edit wins. */
export function reconcile(local: LocalRec | undefined, remote: Rec, device: string): LocalRec {
  if (!local) return { ...remote, dirty: 0 }
  const order = compare(local.vv, remote.vv)
  if (order === 'newer') return local
  if (order === 'older') return { ...remote, dirty: 0 }
  // Identical copies: keep ours, so that it also stays in our file.
  if (order === 'same' && !isLater(local, remote) && !isLater(remote, local)) return local
  const [older, newer] = isLater(local, remote) ? [remote, local] : [local, remote]
  // Two devices can settle the same pair of edits separately. Both results hold everything, so agree on one.
  if (order === 'same') return newer === local ? local : { ...remote, dirty: 0 }
  const merged: LocalRec = { ...newer, vv: join(local.vv, remote.vv), by: device, dirty: 1 }
  if (local.kind === 'note') {
    const text = (r: Rec) => (r.data as { text?: string }).text ?? ''
    merged.data = { text: joinTexts(text(older), text(newer)) }
    merged.deleted = 0
  }
  return merged
}
