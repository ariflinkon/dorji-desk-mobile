import { openDB, type IDBPDatabase } from 'idb'
import { useSyncExternalStore } from 'react'
import { ask, ApiError, sendFile } from './api'
import { keep, uid } from './env'
import { nowIso, setLang, type Lang } from './words'

/**
 * Everything the shop has is kept on this device and read from there, so the app works the same without internet. A change goes into the store
 * and into the outbox at once; the outbox empties itself when there is a connection. Each change has an id of its own and counts once.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rec = { id: string; kind: string; [field: string]: any }
type Op = { n?: number; op: string; kind: string; id: string; data?: Record<string, unknown>; remove?: boolean; at: string }
export type Me = { id: number; name: string; role: 'owner' | 'manager' | 'cutter' | 'karigar' | 'cashier'; branch_id: string | null; by_pin: boolean }
export type Boot = {
  me: Me; shop: { id: string; slug: string }; running: boolean; place_ok: boolean; ends_at: number | null; support: string | null; share: boolean; prefix?: string | null
  may?: { stock: boolean; bulk: boolean; showroom: boolean }; room?: { used: number; most: number | null }; auto?: { name: string; quota: number | null; used: number }[]
  package?: { name: string | null; trial: boolean; status: string | null; ends_at: number | null; url: string; account: string }
  refer?: { code: string; percent: number; friends: number; bought: number }; suspended?: string | null; delete_at?: string | null
}
export type Mine = { worker: Rec | null; work: Rec[]; wages: Rec[]; shop: { name: string } | null }
type Problem = { op: Op; bn: string; en: string; code: string }

let db: IDBPDatabase | null = null
const kinds = new Map<string, Map<string, Rec>>()
let outbox: Op[] = []
export let boot: Boot | null = null
export let mine: Mine | null = null
export const sync = { state: 'idle' as 'idle' | 'busy' | 'offline' | 'error' | 'signedout', last: null as string | null, waiting: 0, files: 0, first: true, problems: [] as Problem[], full: false }

// ------------------------------------------------------------------ telling the pages
let version = 0
const ears = new Set<() => void>()
export function bump() { version++; ears.forEach((f) => f()) }
export function useStore() { return useSyncExternalStore((f) => { ears.add(f); return () => ears.delete(f) }, () => version, () => version) }
export const storeVersion = () => version
/** Reckoned once for every state of the store, however many parts of a page ask for it. */
export function once<T>(make: () => T): () => T { let at = -1, value: T; return () => { if (at !== version) { value = make(); at = version } return value } }

// ------------------------------------------------------------------ reading
export const list = (kind: string): Rec[] => [...(kinds.get(kind)?.values() ?? [])]
export const get = (kind: string, id?: string | null): Rec | undefined => (id ? kinds.get(kind)?.get(id) : undefined)
export const shop = (): Rec => kinds.get('shop')?.values().next().value ?? { id: '', kind: 'shop' }
export const me = () => boot!.me
export const isOwner = () => boot?.me.role === 'owner'
export const isHead = () => boot?.me.role === 'owner' || boot?.me.role === 'manager'
export const isDesk = () => isHead() || boot?.me.role === 'cashier'

// ------------------------------------------------------------------ opening and closing
export async function start(next: Boot) {
  await stop()
  boot = next
  keep.set('boot', next)
  db = await openDB(`dorji-${next.me.id}`, 1, { upgrade(d) { d.createObjectStore('rows', { keyPath: 'id' }); d.createObjectStore('outbox', { keyPath: 'n', autoIncrement: true }); d.createObjectStore('files', { keyPath: 'id' }); d.createObjectStore('meta') } })
  for (const row of (await db.getAll('rows')) as Rec[]) put(row)
  outbox = (await db.getAll('outbox')) as Op[]
  mine = ((await db.get('meta', 'mine')) as Mine) ?? null
  Object.assign(sync, { last: ((await db.get('meta', 'last')) as string) ?? null, first: !(await db.get('meta', 'last')), waiting: outbox.length, problems: ((await db.get('meta', 'problems')) as Problem[]) ?? [], state: 'idle', files: ((await db.getAll('files')) as Kept[]).filter((f) => !f.sent).length })
  follow()
  bump()
}
export async function stop() { db?.close(); db = null; kinds.clear(); outbox = []; mine = null; boot = null }
/** Signing out takes everything of the shop off this device. What was not sent yet is asked about before. */
export async function wipe() { const id = boot?.me.id; await stop(); keep.set('boot', null); if (id) await new Promise<void>((done) => { const r = indexedDB.deleteDatabase(`dorji-${id}`); r.onsuccess = r.onerror = r.onblocked = () => done() }); bump() }
export function setBoot(next: Boot) { boot = next; keep.set('boot', next); bump() }

function put(row: Rec) { let all = kinds.get(row.kind); if (!all) kinds.set(row.kind, (all = new Map())); all.set(row.id, row) }
function follow() { const l = keep.get<Lang>('own-lang') ?? (shop().lang as Lang); if (l) setLang(l) }

// ------------------------------------------------------------------ writing
/** The order in which things are written here is the order in which the server gets them. */
let line: Promise<unknown> = Promise.resolve()
function commit(op: Op, row: Rec | null) {
  if (row) put(row); else kinds.get(op.kind)?.delete(op.id)
  outbox.push(op)
  sync.waiting = outbox.length
  const d = db!
  line = line.then(async () => { const tx = d.transaction(['rows', 'outbox'], 'readwrite'); op.n = (await tx.objectStore('outbox').add(op)) as number; await (row ? tx.objectStore('rows').put(row) : tx.objectStore('rows').delete(op.id)); await tx.done }).catch(() => { sync.full = true; bump() })
  if (op.kind === 'shop') follow()
  bump()
  soon()
}
const tidy = (data: Record<string, unknown>) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))
export function add(kind: string, data: Record<string, unknown>, id = uid()): Rec {
  const clean = tidy(data), row: Rec = { ...clean, id, kind }
  commit({ op: uid(), kind, id, data: clean, at: nowIso() }, row)
  return row
}
export function change(row: Rec, data: Record<string, unknown>): Rec {
  const now = get(row.kind, row.id) ?? row
  const clean = Object.fromEntries(Object.entries(tidy(data)).filter(([k, v]) => JSON.stringify(now[k] ?? null) !== JSON.stringify(v ?? null)).map(([k, v]) => [k, v === '' ? null : v]))
  if (!Object.keys(clean).length) return now
  const next = merge(now, clean)
  commit({ op: uid(), kind: row.kind, id: row.id, data: clean, at: nowIso() }, next)
  return next
}
export const save = (kind: string, row: Rec | null | undefined, data: Record<string, unknown>) => (row ? change(row, data) : add(kind, Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null && v !== ''))))
export function remove(row: Rec) {
  commit({ op: uid(), kind: row.kind, id: row.id, remove: true, at: nowIso() }, null)
  if (row.kind === 'order') for (const kind of ['item', 'trial', 'complaint', 'delivery', 'vendor_job', 'reminder', 'bulk_person']) for (const r of list(kind)) if (r.order_id === row.id) { kinds.get(kind)!.delete(r.id); void db?.delete('rows', r.id) }
}
function merge(row: Rec, data: Record<string, unknown>): Rec { const next: Rec = { ...row, ...data }; for (const [k, v] of Object.entries(data)) if (v === null) delete next[k]; return next }

/** A tailor says a piece is done. The rest follows on the server. */
export function finish(item: string, job: string) {
  const op: Op = { op: uid(), kind: 'finish', id: item, data: { job, done: true }, at: nowIso() }
  if (mine) { mine = { ...mine, work: mine.work.map((w) => (w.id === item ? { ...w, jobs: w.jobs.map((j: Rec) => (j.id === job ? { ...j, done_at: op.at } : j)) } : w)) }; void db!.put('meta', mine, 'mine') }
  outbox.push(op); sync.waiting = outbox.length
  const d = db!
  line = line.then(async () => { op.n = (await d.add('outbox', op)) as number })
  bump(); soon()
}

// ------------------------------------------------------------------ pictures and voice
type Kept = { id: string; blob: Blob; sent: boolean }
const urls = new Map<string, string>()
export async function addFile(blob: Blob): Promise<string> {
  const id = uid()
  await db!.put('files', { id, blob, sent: false } satisfies Kept)
  urls.set(id, URL.createObjectURL(blob)); sync.files++
  bump(); soon()
  return id
}
export async function fileBlob(id: string): Promise<Blob | null> {
  const kept = (await db?.get('files', id)) as Kept | undefined
  if (kept) return kept.blob
  const blob = await ask<Blob>(`files/${id}`, { blob: true }).catch(() => null)
  if (blob) await db?.put('files', { id, blob, sent: true } satisfies Kept).catch(() => {})
  return blob
}
export async function fileUrl(id: string) { const known = urls.get(id); if (known) return known; const blob = await fileBlob(id); if (!blob) return null; const url = URL.createObjectURL(blob); urls.set(id, url); return url }

// ------------------------------------------------------------------ the way to the server
let timer = 0, running = false, again = false
export function soon(wait = 700) { if (typeof window === 'undefined') return; clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), wait) }

export async function syncNow(): Promise<void> {
  if (!db || !boot) return
  if (running) { again = true; return }
  running = true; sync.state = 'busy'; bump()
  const d = db
  try {
    await line
    let more = true
    while (more && db === d) {
      const ops = outbox.slice(0, 100)
      const cursor = ((await d.get('meta', 'cursor')) as number) ?? 0
      const answer = await ask<{ results: { op: string; ok: boolean; bn?: string; en?: string; code?: string }[]; rows?: Rec[]; cursor?: number; more?: boolean; mine?: Mine }>('sync', { body: { cursor, ops: ops.map(({ n: _, ...op }) => op) } })
      if (db !== d) return
      const done = new Set(answer.results.map((r) => r.op))
      const gone = outbox.filter((o) => done.has(o.op))
      outbox = outbox.filter((o) => !done.has(o.op))
      const tx = d.transaction(['rows', 'outbox', 'meta'], 'readwrite')
      for (const o of gone) if (o.n) void tx.objectStore('outbox').delete(o.n)
      let next = answer.cursor ?? 0
      for (const r of answer.results) if (!r.ok) {
        const op = gone.find((o) => o.op === r.op)!
        sync.problems = [{ op, bn: r.bn ?? '', en: r.en ?? '', code: r.code ?? '' }, ...sync.problems].slice(0, 30)
        // The server did not take it, so what stands there counts: this device reads everything once more.
        kinds.get(op.kind)?.delete(op.id); void tx.objectStore('rows').delete(op.id); next = -1
      }
      for (const { seq: _, data, ...r } of (answer.rows ?? []) as Rec[]) {
        if (r.gone) { kinds.get(r.kind)?.delete(r.id); void tx.objectStore('rows').delete(r.id); continue }
        let row: Rec = { ...(data as object), id: r.id, kind: r.kind }
        let there = true
        for (const o of outbox) if (o.id === r.id && o.kind === r.kind) { if (o.remove) there = false; else row = merge(row, o.data ?? {}) }
        if (there) { put(row); void tx.objectStore('rows').put(row) }
      }
      if (answer.mine) { mine = answer.mine; void tx.objectStore('meta').put(mine, 'mine') }
      sync.last = nowIso()
      const again0 = next === -1
      if (answer.cursor !== undefined) void tx.objectStore('meta').put(again0 ? 0 : next, 'cursor')
      void tx.objectStore('meta').put(sync.last, 'last'); void tx.objectStore('meta').put(sync.problems, 'problems')
      await tx.done
      sync.waiting = outbox.length
      more = !!answer.more || again0 || outbox.length > 0
      bump()
    }
    sync.first = false
    follow()
    for (const f of (await d.getAll('files')) as Kept[]) {
      if (f.sent) continue
      try { await sendFile(f.id, f.blob) } catch (e) {
        if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) throw e
        if (e.code === 'ROOM') { sync.problems = [{ op: { op: f.id, kind: 'file', id: f.id, at: nowIso() }, bn: e.bn, en: e.en, code: e.code }, ...sync.problems.filter((p) => p.code !== 'ROOM')]; break }
      }
      await d.put('files', { ...f, sent: true })
    }
    sync.files = ((await d.getAll('files')) as Kept[]).filter((f) => !f.sent).length
    sync.state = 'idle'
  } catch (e) {
    if (db === d) sync.state = e instanceof ApiError && e.status === 401 ? 'signedout' : e instanceof ApiError && e.status !== 0 ? 'error' : 'offline'
  } finally {
    running = false
    bump()
    if (again) { again = false; soon(300) }
  }
}
export function forgetProblems() { sync.problems = []; void db?.put('meta', [], 'problems'); bump() }
/** Everything once more from the server, for a device that looks wrong. */
export async function readAgain() { await db?.put('meta', 0, 'cursor'); await syncNow() }

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => soon(100))
  window.addEventListener('focus', () => soon(200))
  setInterval(() => { if (document.visibilityState === 'visible') void syncNow() }, 30000)
}
