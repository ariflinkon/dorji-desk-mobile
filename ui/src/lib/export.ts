import { customerDue, customerName, garmentName, itemsOf, JOB, METHOD, SPENT, STAGE, sumOf, WAGE, workerOf } from './books'
import { itemTotal } from './calc'
import { get, list, type Rec } from './store'
import { dayOf } from './words'
import { toXlsx, type Table } from './xlsx'

/** The whole shop as one Excel file. It works offline and after a package has ended. */
export function everything(): Blob {
  const by = (kind: string) => list(kind).sort((a, b) => ((a.at ?? '') < (b.at ?? '') ? -1 : 1)), day = (at?: string) => (at ? dayOf(at) : '')
  const fields = [...new Map<string, string>(list('garment').flatMap((g) => (g.fields ?? []).map((f: Rec) => [f.k, f.bn] as [string, string]))).entries()]
  const tables: Table[] = [
    { name: 'কাস্টমার', rows: [['নাম', 'মোবাইল', 'ঠিকানা', 'নোট', 'বাকি'], ...by('customer').map((c) => [c.name, c.phone, c.address, c.note, customerDue(c)])] },
    { name: 'মাপ', rows: [['কাস্টমার', 'কার মাপ', 'পোশাক', 'তারিখ', 'একক', ...fields.map(([, n]) => n), 'নোট'], ...by('measure').map((m) => [get('customer', m.customer_id)?.name, get('person', m.person_id)?.name, garmentName(get('garment', m.garment_id)), day(m.at), m.unit, ...fields.map(([k]) => m.values?.[k]), m.note])] },
    { name: 'অর্ডার', rows: [['মেমো', 'কাস্টমার', 'মোবাইল', 'তারিখ', 'ট্রায়াল', 'ডেলিভারি', 'অবস্থা', 'মোট', 'জমা', 'বাকি', 'নোট'], ...by('order').map((o) => { const s = sumOf(o); return [o.memo, customerName(o), get('customer', o.customer_id)?.phone, day(o.at), o.trial, o.due, o.status, s.total, s.paid, s.due, o.note] })] },
    { name: 'পোশাক', rows: [['মেমো', 'পোশাক', 'কার', 'সংখ্যা', 'দর', 'মোট', 'ধাপ', 'কারিগর'], ...by('order').flatMap((o) => itemsOf(o.id).map((i) => [o.memo, i.name, get('person', i.person_id)?.name, i.qty ?? 1, i.price, itemTotal(i), STAGE(i.stage ?? 'new'), (i.jobs ?? []).map((j: Rec) => `${JOB(j.job)}: ${get('worker', j.worker_id)?.name ?? ''}`).join(', ')]))] },
    { name: 'জমা', rows: [['তারিখ', 'মেমো', 'ধরন', 'মাধ্যম', 'টাকা', 'নোট'], ...by('payment').map((p) => [day(p.at), get('order', p.order_id)?.memo, p.type, METHOD(p.method), p.type === 'refund' ? -p.amount : p.amount, p.note])] },
    { name: 'কারিগর', rows: [['নাম', 'মোবাইল', 'কাজ', 'পাওনা', 'দাদন'], ...by('worker').map((w) => { const s = workerOf(w); return [w.name, w.phone, JOB(w.job), s.due, s.dadon] })] },
    { name: 'মজুরির খাতা', rows: [['তারিখ', 'কারিগর', 'ধরন', 'টাকা', 'নোট'], ...by('wage').map((w) => [day(w.at), get('worker', w.worker_id)?.name, WAGE(w.type), w.amount, w.note])] },
    { name: 'খরচ', rows: [['তারিখ', 'খাত', 'টাকা', 'মাধ্যম', 'নোট'], ...by('expense').map((e) => [day(e.at), SPENT(e.category), e.amount, METHOD(e.method), e.note])] },
    { name: 'স্টক', rows: [['তারিখ', 'মাল', 'ধরন', 'পরিমাণ', 'টাকা', 'সাপ্লায়ার'], ...by('stock_move').map((m) => [day(m.at), get('stock', m.stock_id)?.name, m.type, m.qty, m.amount, get('supplier', m.supplier_id)?.name])] },
  ]
  return toXlsx(tables)
}
