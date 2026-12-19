import { useSyncExternalStore } from 'react'

export function createStore<T extends object>(initial: T) {
  let state = initial
  const subs = new Set<() => void>()
  const get = () => state
  return {
    get,
    set(patch: Partial<T>) { state = { ...state, ...patch }; subs.forEach((f) => f()) },
    use: () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, get),
  }
}
