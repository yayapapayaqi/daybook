import { useSyncExternalStore } from 'react'

const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash).replace(/^#\/?/, '').split('/')
export const go = (path: string, replace = false) => {
  if (replace) location.replace(`#/${path}`)
  else location.hash = `/${path}`
}
