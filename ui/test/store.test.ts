import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'

/** The server for these tests: it keeps what it gets, counts each change once, and can be out of reach or lose its answer on the way. */
type Op = { op: string; kind: string; id: string; data?: Record<string, unknown>; remove?: boolean }
const server = { up: true, lose: false, no: '', seen: new Set<string>(), rows: new Map<string, { id: string; kind: string; seq: number; data: Record<string, unknown> }>(), seq: 0, created: 0 }
vi.mock('../src/lib/api', () => {
  class ApiError extends Error { status = 0; code = ''; bn = ''; en = '' }
  const ask = async (_: string, { body }: { body: { cursor: number; ops: Op[] } }) => {
    if (!server.up) throw new ApiError('offline')
    const results = body.ops.map((o) => {
      if (o.kind === server.no) return { op: o.op, ok: false, bn: 'না', en: 'No', code: 'NO' }
      if (!server.seen.has(o.op)) { server.seen.add(o.op); const old = server.rows.get(o.id); if (!old) server.created++; server.rows.set(o.id, { id: o.id, kind: o.kind, seq: ++server.seq, data: { ...old?.data, ...o.data } }) }
      return { op: o.op, ok: true }
    })
    if (server.lose) { server.lose = false; throw new ApiError('lost') }
    return { results, rows: [...server.rows.values()].filter((r) => r.seq > body.cursor), cursor: server.seq, more: false }
  }
  return { ApiError, ask, sendFile: async () => {}, words: String }
})
const store = await import('../src/lib/store')
const boot = (id: number) => ({ me: { id, name: 'Owner', role: 'owner', branch_id: null, by_pin: false }, shop: { id: 's', slug: 's' }, running: true, place_ok: true, ends_at: null, support: null, share: true }) as unknown as import('../src/lib/store').Boot
let phone = 0
beforeEach(async () => { Object.assign(server, { up: true, lose: false, no: '', seq: 0, created: 0 }); server.seen.clear(); server.rows.clear(); await store.start(boot(++phone)) })

it('takes an order without internet, keeps it over a restart and sends it once', async () => {
  server.up = false
  const customer = store.add('customer', { name: 'Karim' }), order = store.add('order', { customer_id: customer.id, memo: 'A-1' })
  store.change(order, { note: 'Soon' })
  await store.syncNow()
  expect([store.sync.state, store.sync.waiting]).toEqual(['offline', 3])
  await store.start(boot(phone))
  expect(store.get('order', order.id)).toMatchObject({ memo: 'A-1', note: 'Soon' })
  // The first answer gets lost, so all of it is sent again.
  Object.assign(server, { up: true, lose: true })
  await store.syncNow(); await store.syncNow()
  expect([store.sync.state, store.sync.waiting, server.created]).toEqual(['idle', 0, 2])
  expect(store.list('order')).toHaveLength(1)
  // A new phone of the same shop gets all of it back.
  await store.start(boot(++phone)); await store.syncNow()
  expect(store.get('order', order.id)?.note).toBe('Soon')
})
it('gives way to the server when it refuses, and says so', async () => {
  server.no = 'payment'
  store.add('payment', { amount: 5 })
  await store.syncNow()
  expect(store.list('payment')).toHaveLength(0)
  expect(store.sync.problems[0].code).toBe('NO')
  expect(store.sync.waiting).toBe(0)
})
