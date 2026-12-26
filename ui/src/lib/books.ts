import { atRisk, flows, isReady, loads, orderSum, type Sum, workerSum } from './calc'
import { get, list, once, shop, type Rec } from './store'
import { plain, t, today } from './words'

/** The store, put in order for the pages. Each is reckoned once for a state of the store. */
function groups(kind: string, by: string) { return once(() => { const all = new Map<string, Rec[]>(); for (const r of list(kind)) { const k = r[by]; if (k) (all.get(k) ?? all.set(k, []).get(k)!).push(r) } return all }) }
const g = { item: groups('item', 'order_id'), payment: groups('payment', 'order_id'), trial: groups('trial', 'order_id'), complaint: groups('complaint', 'order_id'), vendor: groups('vendor_job', 'order_id'), delivery: groups('delivery', 'order_id'), person: groups('person', 'customer_id'), order: groups('order', 'customer_id'), measure: groups('measure', 'customer_id'), wage: groups('wage', 'worker_id'), bulk: groups('bulk_person', 'order_id'), reminder: groups('reminder', 'order_id') }
const of = (all: Map<string, Rec[]>, id: string) => all.get(id) ?? []
export const itemsOf = (order: string) => of(g.item(), order)
export const paymentsOf = (order: string) => of(g.payment(), order).sort((a, b) => ((a.at ?? '') < (b.at ?? '') ? -1 : 1))
export const trialsOf = (order: string) => of(g.trial(), order)
export const complaintsOf = (order: string) => of(g.complaint(), order)
export const vendorsOf = (order: string) => of(g.vendor(), order)
export const deliveriesOf = (order: string) => of(g.delivery(), order)
export const remindersOf = (order: string) => of(g.reminder(), order)
export const bulkOf = (order: string) => of(g.bulk(), order)
export const peopleOf = (customer: string) => of(g.person(), customer)
export const ordersOf = (customer: string) => of(g.order(), customer).slice().sort((a, b) => ((a.at ?? '') < (b.at ?? '') ? 1 : -1))
export const measuresOf = (customer: string) => of(g.measure(), customer).slice().sort((a, b) => ((a.at ?? '') < (b.at ?? '') ? 1 : -1))
export const wagesOf = (worker: string) => of(g.wage(), worker).slice().sort((a, b) => ((a.at ?? '') < (b.at ?? '') ? 1 : -1))
/** The newest measures of a person for a garment. */
export const lastMeasure = (person: string, garment: string) => { const p = get('person', person); return p ? measuresOf(p.customer_id).find((m) => m.person_id === person && m.garment_id === garment) : undefined }

const sums = once(() => new Map<string, Sum>())
export function sumOf(order: Rec): Sum { const all = sums(); let s = all.get(order.id); if (!s) all.set(order.id, (s = orderSum(order, { items: itemsOf(order.id), payments: paymentsOf(order.id), trials: trialsOf(order.id), complaints: complaintsOf(order.id) }))); return s }
const loose = once(() => { const all = new Map<string, number>(); for (const p of list('payment')) if (p.customer_id && !p.order_id) all.set(p.customer_id, (all.get(p.customer_id) ?? 0) + (p.type === 'refund' ? -p.amount : p.amount)); return all })
export const customerDue = (c: Rec) => Math.round(((c.opening ?? 0) + ordersOf(c.id).filter((o) => o.status !== 'quote').reduce((a, o) => a + sumOf(o).due, 0) - (loose().get(c.id) ?? 0)) * 100) / 100
export const workerOf = (w: Rec) => workerSum(w, wagesOf(w.id))

export const stagesOn = (): string[] => shop().stages ?? ['new', 'cut', 'sew', 'iron', 'trial', 'alter', 'ready', 'done']
export const openOrders = once(() => list('order').filter((o) => o.status === 'open' || !o.status).sort((a, b) => ((a.due ?? '9') < (b.due ?? '9') ? -1 : 1)))
export const allReady = (o: Rec) => { const all = itemsOf(o.id); return all.length > 0 && all.every(isReady) }
export const dayLoads = once(() => loads(openOrders(), itemsOf))
export const risky = once(() => openOrders().filter((o) => o.due >= today() && atRisk(o, itemsOf(o.id), stagesOn())))
export const lateOrders = once(() => openOrders().filter((o) => o.due && o.due < today()))
export const cashFlows = once(() => flows({ payments: list('payment'), wages: list('wage'), expenses: list('expense'), moves: list('stock_move') }))
/** Ready, and nobody came for so many days since it was. */
export function unclaimed(days: number) { const line = Date.now() - days * 864e5; return openOrders().filter((o) => allReady(o) && Date.parse(readySince(o)) <= line) }
export const readySince = (o: Rec): string => itemsOf(o.id).map((i) => (i.log ?? []).filter((l: Rec) => l.s === 'ready').at(-1)?.at ?? o.due ?? o.at).sort().at(-1) ?? o.at
export const stockMoves = groups('stock_move', 'stock_id')
export const leftOf = once(() => { const all = new Map<string, number>(); for (const m of list('stock_move')) all.set(m.stock_id, Math.round(((all.get(m.stock_id) ?? 0) + (m.qty ?? 0)) * 1000) / 1000); return all })
export const lowStock = once(() => list('stock').filter((s) => !s.off && s.low != null && (leftOf().get(s.id) ?? 0) <= s.low))

/** One box finds a person by name or number, and an order by its memo. */
export function find(text: string, most = 30): { customers: Rec[]; orders: Rec[] } {
  const q = plain(text).trim().toLowerCase(); if (!q) return { customers: [], orders: [] }
  const loosely = q.replace(/[^a-z0-9ঀ-৿]/g, ''), ids = new Set(list('person').filter((p) => String(p.name).toLowerCase().includes(q)).map((p) => p.customer_id))
  const customers = list('customer').filter((c) => ids.has(c.id) || String(c.name).toLowerCase().includes(q) || (/^\d{3,}$/.test(loosely) && String(c.phone ?? '').includes(loosely))).slice(0, most)
  return { customers, orders: list('order').filter((o) => String(o.memo).toLowerCase().replace(/[^a-z0-9]/g, '').includes(loosely) && loosely.length > 0).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, most) }
}

// ------------------------------------------------------------------ words for what the records hold
export const garments = once(() => list('garment').sort((a, b) => (a.sort ?? 99) - (b.sort ?? 99)))
export const garmentName = (g?: Rec) => (g ? t(g.name, g.name_en || g.name) : '')
export const customerName = (o: Rec) => get('customer', o.customer_id)?.name ?? t('কাস্টমার', 'Customer')
export const STAGE = (s: string): string => ({ new: t('অর্ডার গ্রহণ', 'Order taken'), cut: t('কাটিং', 'Cutting'), sew: t('সেলাই', 'Sewing'), hand: t('হাতের কাজ', 'Hand work'), iron: t('আয়রন ও ফিনিশিং', 'Ironing'), trial: t('ট্রায়াল রেডি', 'Trial ready'), alter: t('অল্টারেশন', 'Alteration'), ready: t('ডেলিভারি রেডি', 'Ready'), done: t('ডেলিভারি সম্পন্ন', 'Delivered') })[s] ?? s
export const METHOD = (m?: string): string => ({ cash: t('নগদ টাকা', 'Cash'), bkash: t('বিকাশ', 'bKash'), nagad: t('নগদ', 'Nagad'), rocket: t('রকেট', 'Rocket'), card: t('কার্ড', 'Card'), bank: t('ব্যাংক', 'Bank') })[m ?? 'cash'] ?? ''
export const GROUP = (k?: string): string => ({ gents: t('জেন্টস', 'Gents'), ladies: t('লেডিস', 'Ladies'), kids: t('বাচ্চা', 'Kids'), uniform: t('ইউনিফর্ম', 'Uniform') })[k ?? 'gents'] ?? ''
export const JOB = (j?: string): string => ({ karigar: t('কারিগর', 'Tailor'), cutter: t('কাটিং মাস্টার', 'Cutting master'), helper: t('হেল্পার', 'Helper'), cut: t('কাটিং', 'Cutting'), sew: t('সেলাই', 'Sewing'), hand: t('হাতের কাজ', 'Hand work'), iron: t('আয়রন', 'Ironing'), alter: t('অল্টারেশন', 'Alteration') })[j ?? 'karigar'] ?? ''
export const ROLE = (r: string): string => ({ owner: t('মালিক', 'Owner'), manager: t('ম্যানেজার', 'Manager'), cutter: t('কাটিং মাস্টার', 'Cutting master'), karigar: t('কারিগর', 'Tailor'), cashier: t('ক্যাশিয়ার', 'Cashier') })[r] ?? r
export const WAGE = (w: string): string => ({ piece: t('পিস কাজের মজুরি', 'Piece work'), salary: t('বেতন', 'Salary'), overtime: t('ওভারটাইম', 'Overtime'), bonus: t('বোনাস', 'Bonus'), fix: t('সংশোধনী', 'Correction'), khoraki: t('খোরাকি', 'Weekly keep'), paid: t('মজুরি দেওয়া', 'Wages paid'), advance: t('দাদন / অগ্রিম', 'Advance'), cut: t('দাদন কাটা', 'Advance taken back'), fine: t('জরিমানা', 'Fine') })[w] ?? w
export const SPEND: string[] = ['rent', 'power', 'supplies', 'food', 'transport', 'repair', 'other']
export const SPENT = (c: string): string => ({ rent: t('দোকান ভাড়া', 'Rent'), power: t('বিদ্যুৎ ও ইন্টারনেট', 'Power and internet'), supplies: t('সুতা ও টুকিটাকি', 'Supplies'), food: t('চা-নাস্তা', 'Tea and food'), transport: t('যাতায়াত', 'Transport'), repair: t('মেশিন মেরামত', 'Machine repair'), other: t('অন্যান্য', 'Other') })[c] ?? c
