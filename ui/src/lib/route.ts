import { useSyncExternalStore } from 'react'
import { APP, BASE } from './env'

/** The address of a page: /orders/uuid?tab=x. In the browser below the folder of the app. */
const root = APP || !BASE ? '' : new URL(BASE).pathname.replace(/\/$/, '')
const ears = new Set<() => void>()
const tell = () => ears.forEach((f) => f())
let depth = 0
if (typeof window !== 'undefined') window.addEventListener('popstate', () => { depth = (history.state as { depth?: number } | null)?.depth ?? 0; tell() })
const here = () => (location.pathname.startsWith(root) ? location.pathname.slice(root.length) : location.pathname) + location.search
export function go(to: string, replace = false) { if (to === here() && !replace) return; if (!replace) depth++; history[replace ? 'replaceState' : 'pushState']({ depth }, '', root + to); scrollTo(0, 0); tell() }
export function back(usual = '/') { if (depth > 0) history.back(); else go(usual, true) }
export const canBack = () => depth > 0
export function useRoute() {
  const at = useSyncExternalStore((f) => { ears.add(f); return () => ears.delete(f) }, here)
  const [path, query] = at.split('?')
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(query ?? ''), at }
}
