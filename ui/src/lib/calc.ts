import type { Rec } from './store'
import { addDays, dayOf, daysTo, dow, today } from './words'

/** All reckoning of the app. Pure: rows in, numbers out. The server reckons orders the same way in app/Support/Sums.php. */
export const STAGES = ['new', 'cut', 'sew', 'hand', 'iron', 'trial', 'alter', 'ready', 'done'] as const
export type Stage = (typeof STAGES)[number]
export const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'bank'] as const
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
export const r2 = (v: number) => Math.round(v * 100) / 100
const sum = <T,>(all: T[], of: (row: T) => number) => all.reduce((a, row) => a + of(row), 0)

// ------------------------------------------------------------------ orders
export type Sum = { total: number; paid: number; due: number }
export const itemTotal = (i: Rec) => n(i.price) * (i.qty === undefined ? 1 : n(i.qty)) + n(i.extra)
export function orderSum(order: Rec, parts: { items: Rec[]; payments: Rec[]; trials: Rec[]; complaints: Rec[] }): Sum {
  const total = order.status === 'cancelled' ? 0 : Math.max(0, sum(parts.items, itemTotal) + sum(parts.trials, (x) => n(x.charge)) - sum(parts.complaints, (x) => n(x.amount)) + n(order.urgent) - n(order.discount))
  const paid = sum(parts.payments, (p) => (p.type === 'in' || p.type === 'fix' ? n(p.amount) : p.type === 'refund' ? -n(p.amount) : 0))
  return { total: r2(total), paid: r2(paid), due: r2(total - paid) }
}

// ------------------------------------------------------------------ steps of the work
export const stageOf = (i: Rec): Stage => (STAGES.includes(i.stage) ? i.stage : 'new')
/** The steps this garment goes through: those the shop uses, and the optional ones only when they are wanted. */
export function stepsOf(i: Rec, on: string[]): Stage[] {
  const hand = i.hand || (i.jobs ?? []).some((j: Rec) => j.job === 'hand')
  return STAGES.filter((s) => s === 'new' || s === 'ready' || s === 'done' || s === stageOf(i) || (s === 'hand' ? hand : s === 'alter' ? false : on.includes(s)))
}
export function nextStage(i: Rec, on: string[]): Stage | null { const at = STAGES.indexOf(stageOf(i)); return stepsOf(i, on).find((s) => STAGES.indexOf(s) > at) ?? null }
export const isReady = (i: Rec) => stageOf(i) === 'ready' || stageOf(i) === 'done'
export const isLate = (o: Rec) => o.status === 'open' && !!o.due && o.due < today()

// ------------------------------------------------------------------ tailors
/** What a tailor is owed (or owes, below zero) and the advance that still has to come back. */
export function workerSum(worker: Rec, wages: Rec[]) {
  let due = n(worker.opening_due), dadon = n(worker.opening_dadon), earned = 0
  for (const w of wages) {
    const a = n(w.amount)
    if (['piece', 'salary', 'overtime', 'bonus', 'fix'].includes(w.type)) { due += a; earned += a }
    else if (w.type === 'khoraki' || w.type === 'paid') due -= a
    else if (w.type === 'fine') { due -= a; earned -= a }
    else if (w.type === 'advance') dadon += a
    else if (w.type === 'cut') { due -= a; dadon -= a }
  }
  return { due: r2(due), dadon: r2(dadon), earned: r2(earned) }
}
/** The instalment that is taken from the wages of this week, never more than there is. */
export const instalment = (worker: Rec, s: { due: number; dadon: number }) => r2(Math.max(0, Math.min(n(worker.instalment), s.dadon, s.due)))
/** The salary of a month: each day away costs a thirtieth, half a day half of that. */
export function monthPay(worker: Rec, attendance: Rec[], month: string, overtime: number) {
  const days = attendance.filter((a) => a.worker_id === worker.id && String(a.day).startsWith(month))
  const away = sum(days, (a) => (a.state === 'absent' ? 1 : a.state === 'half' ? 0.5 : 0)), hours = sum(days, (a) => n(a.hours))
  return { away, hours, salary: r2(Math.max(0, n(worker.salary) - (n(worker.salary) / 30) * away)), overtime: r2(hours * overtime) }
}

// ------------------------------------------------------------------ money in and out
export type Flow = { id: string; day: string; at: string; in: number; out: number; method: string; what: string; row: Rec }
/** Every taka that really moved, from all the books. `what` names the reason; the page puts it in words. */
export function flows(books: { payments: Rec[]; wages: Rec[]; expenses: Rec[]; moves: Rec[] }): Flow[] {
  const all: Flow[] = []
  const put = (row: Rec, amount: number, what: string) => { if (amount) all.push({ id: row.id, at: row.at ?? '', day: row.at ? dayOf(row.at) : '', in: amount > 0 ? amount : 0, out: amount < 0 ? -amount : 0, method: row.method ?? 'cash', what, row }) }
  for (const p of books.payments) put(p, p.type === 'in' || p.type === 'fix' ? n(p.amount) : -n(p.amount), p.type)
  for (const w of books.wages) if (['khoraki', 'paid', 'advance'].includes(w.type)) put(w, -n(w.amount), 'wage')
  for (const e of books.expenses) put(e, -n(e.amount), 'expense')
  for (const m of books.moves) { if (m.type === 'sale') put(m, n(m.amount), 'sale'); if (m.type === 'buy' && !m.supplier_id) put(m, -n(m.amount), 'buy') }
  return all.sort((a, b) => (a.at < b.at ? 1 : -1))
}
export const inHand = (all: Flow[], method = 'cash', until?: string) => r2(sum(all.filter((f) => f.method === method && (!until || f.day <= until)), (f) => f.in - f.out))

export type Profit = { orders: number; sales: number; stock: number; wages: number; vendors: number; cloth: number; expenses: number; rent: number; net: number; count: number }
/** Profit counts what was earned and used in the time, not what was paid. */
export function profit(from: string, to: string, b: { orders: { order: Rec; total: number }[]; wages: Rec[]; vendorJobs: Rec[]; moves: Rec[]; expenses: Rec[] }): Profit {
  const inside = (at?: string) => { if (!at) return false; const d = dayOf(at); return d >= from && d <= to }
  const taken = b.orders.filter((o) => inside(o.order.at) && o.order.status !== 'cancelled' && o.order.status !== 'quote')
  const orders = sum(taken, (o) => o.total), stock = sum(b.moves.filter((m) => m.type === 'sale' && inside(m.at)), (m) => n(m.amount))
  const wages = sum(b.wages.filter((w) => inside(w.at)), (w) => (['piece', 'salary', 'overtime', 'bonus', 'fix'].includes(w.type) ? n(w.amount) : w.type === 'fine' ? -n(w.amount) : 0))
  const vendors = sum(b.vendorJobs.filter((v) => inside(v.sent_at)), (v) => n(v.cost))
  const cloth = sum(b.moves.filter((m) => ['use', 'sale', 'loss'].includes(m.type) && inside(m.at)), (m) => -n(m.qty) * n(m.cost))
  const spent = b.expenses.filter((e) => inside(e.at)), expenses = sum(spent, (e) => n(e.amount)), rent = sum(spent.filter((e) => e.category === 'rent'), (e) => n(e.amount))
  return { orders: r2(orders), stock: r2(stock), sales: r2(orders + stock), wages: r2(wages), vendors: r2(vendors), cloth: r2(cloth), expenses: r2(expenses), rent: r2(rent), net: r2(orders + stock - wages - vendors - cloth - expenses), count: taken.length }
}

// ------------------------------------------------------------------ how full the days are
export type Load = { orders: number; weight: number }
export function loads(orders: Rec[], itemsOf: (order: string) => Rec[]): Map<string, Load> {
  const days = new Map<string, Load>()
  for (const o of orders) {
    if (o.status !== 'open' || !o.due) continue
    const d = days.get(o.due) ?? { orders: 0, weight: 0 }
    d.orders++; d.weight = r2(d.weight + sum(itemsOf(o.id).filter((i) => !isReady(i)), weightOf)); days.set(o.due, d)
  }
  return days
}
export const weightOf = (i: Rec) => (i.weight === undefined ? 1 : n(i.weight)) * (i.qty === undefined ? 1 : n(i.qty))
export function pressure(load: Load | undefined, shop: Rec, more = 0): 'free' | 'busy' | 'full' {
  const by = Math.max((n(load?.weight) + more) / (n(shop.day_weight) || 20), n(load?.orders) / (n(shop.day_orders) || 15))
  return by >= 1 ? 'full' : by >= 0.7 ? 'busy' : 'free'
}
/** The first day on which this work can be ready without pushing out other work. */
export function safeDay(days: Map<string, Load>, shop: Rec, weight: number, urgent = false): string {
  const first = addDays(today(), urgent ? 2 : n(shop.ready_days) || 7), room = n(shop.day_weight) || 20, most = n(shop.day_orders) || 15
  for (let k = 0; k < 120; k++) {
    const day = addDays(first, k), load = days.get(day)
    if ((shop.off_days ?? []).includes(dow(day))) continue
    if (n(load?.orders) < most && (n(load?.weight) + weight <= room || !load)) return day
  }
  return first
}
/** Orders that will hardly be ready: each step that is left takes most of a day. */
export function atRisk(o: Rec, items: Rec[], on: string[]) {
  if (o.status !== 'open' || !o.due) return false
  const left = Math.max(0, ...items.map((i) => (isReady(i) ? 0 : stepsOf(i, on).filter((s) => STAGES.indexOf(s) > STAGES.indexOf(stageOf(i)) && s !== 'done').length)))
  return left > 0 && daysTo(o.due) < left * 0.7
}

// ------------------------------------------------------------------ measures
/** What looks like a slip of the pen: outside what a person can be, or far from last time. */
export function odd(field: { min: number; max: number }, value: number, unit: string, last?: number | null): 'range' | 'change' | null {
  const by = unit === 'cm' ? 2.54 : 1
  if (value < field.min * by || value > field.max * by) return 'range'
  return last != null && last > 0 && Math.abs(value - last) > Math.max(2.5 * by, last * 0.12) ? 'change' : null
}
export const convert = (v: number, from: string, to: string) => (from === to ? v : to === 'cm' ? Math.round(v * 2.54 * 10) / 10 : Math.round((v / 2.54) * 4) / 4)

// ------------------------------------------------------------------ cloth
/** Yards of cloth for a garment: the usual need, more for a big size and long sleeves, and for cloth that is narrower than 44 inches. */
export function clothNeed(garment: Rec, size: 'S' | 'M' | 'L' | 'XL' | 'XXL', width: number, qty: number, lining: boolean) {
  const by = { S: 0.88, M: 1, L: 1.1, XL: 1.2, XXL: 1.32 }[size], one = n(garment.cloth) * by * Math.min(1.7, Math.max(0.62, 44 / width))
  const cloth = Math.ceil(one * qty * 4) / 4
  return { cloth, metres: r2(cloth * 0.9144), lining: lining ? Math.ceil(one * 0.8 * qty * 4) / 4 : 0 }
}
export const stockLeft = (stock: Rec, moves: Rec[]) => Math.round(sum(moves.filter((m) => m.stock_id === stock.id), (m) => n(m.qty)) * 1000) / 1000
export const supplierDue = (s: Rec, moves: Rec[], payments: Rec[]) => r2(n(s.opening) + sum(moves.filter((m) => m.supplier_id === s.id && m.type === 'buy'), (m) => n(m.amount)) - sum(payments.filter((p) => p.supplier_id === s.id), (p) => n(p.amount)))

/** The price while a season is on. Old orders keep theirs, because every order holds its own price. */
export const seasonOn = (shop: Rec): Rec | undefined => (shop.seasons ?? []).find((s: Rec) => s.on)
export const priced = (price: number, shop: Rec) => { const s = seasonOn(shop); return s ? Math.round(price * (1 + n(s.percent) / 100)) : price }
