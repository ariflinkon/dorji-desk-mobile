import { bulkOf, customerName, itemsOf, JOB, METHOD, paymentsOf, sumOf, WAGE, wagesOf, workerOf } from './books'
import { itemTotal } from './calc'
import { brand } from './env'
import { ready } from './look'
import { mainColour, Paper } from './paper'
import { SHAPES } from './shapes'
import { fileUrl, get, shop, type Rec } from './store'
import { trackLink } from './texts'
import { clock, date, digits, inches, nowIso, num, taka, t } from './words'

/** Each paper of the shop. `size` is 'a' for a sheet, or the width of the roll. */
export type Size = 'a' | '2' | '3'
const start = (size: Size, wide = 1240) => (size === 'a' ? new Paper(wide) : new Paper(size === '2' ? 384 : 576, true))
async function logo(): Promise<HTMLImageElement | null> { const id = shop().logo; const url = id ? await fileUrl(id) : brand.pictures.icon ?? null; if (!url) return null; const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url; try { await i.decode(); return i.width ? i : null } catch { return null } }

async function top(p: Paper, title: string) {
  const s = shop(), img = await logo()
  if (img) p.picture(img, p.black ? 0.4 : 0.14, 'center', p.black ? 4 : 4)
  p.text(s.name ?? brand.name, { size: p.black ? 1.5 : 1.9, head: true, align: 'center', color: mainColour() })
  p.text([s.address, s.phone && `${t('মোবাইল', 'Mobile')}: ${digits(s.phone)}`].filter(Boolean).join('\n'), { size: 0.9, align: 'center' })
  p.gap(0.4).text(title, { head: true, align: 'center', size: 1.1 }).rule()
}
const forWhom = (i: Rec, o: Rec) => { const p = get('person', i.person_id); return p && p.name !== customerName(o) ? ` (${p.name})` : '' }

/** The memo. `copy` says whose it is; the copy of the shop also has the PIN left out, for that is the customer's. */
export async function memo(order: Rec, size: Size, copy: 'customer' | 'shop'): Promise<HTMLCanvasElement> {
  await ready()
  const p = start(size, 874), c = get('customer', order.customer_id), sum = sumOf(order), items = itemsOf(order.id)
  await top(p, `${order.status === 'quote' ? t('কোটেশন', 'Quotation') : order.type === 'bulk' ? t('চালান', 'Invoice') : t('মেমো', 'Memo')} ${order.memo}`)
  p.text(copy === 'customer' ? t('কাস্টমার কপি', 'Customer copy') : t('দোকান কপি', 'Shop copy'), { size: 0.8, align: 'right' })
  p.pair(t('নাম', 'Name'), c?.name ?? '', { bold: true }); if (c?.phone) p.pair(t('মোবাইল', 'Mobile'), digits(c.phone)); p.pair(t('অর্ডারের তারিখ', 'Ordered'), date(order.at, true))
  if (order.trial) p.pair(t('ট্রায়াল', 'Trial'), date(order.trial, true)); if (order.due) p.pair(t('ডেলিভারি', 'Delivery'), date(order.due, true), { bold: true, size: 1.12 })
  p.gap(0.4).table([{ title: t('পোশাক', 'Garment'), wide: 0.5 }, { title: t('সংখ্যা', 'Qty'), wide: 0.15, right: true }, { title: t('টাকা', 'Taka'), wide: 0.35, right: true }], items.map((i) => [i.name + forWhom(i, order), num(i.qty ?? 1), num(itemTotal(i))]))
  p.gap(0.3); if (order.urgent) p.pair(t('জরুরি চার্জ', 'Urgent'), num(order.urgent)); if (order.discount) p.pair(t('ডিসকাউন্ট', 'Discount'), `−${num(order.discount)}`)
  p.pair(t('মোট', 'Total'), taka(sum.total), { bold: true })
  for (const x of paymentsOf(order.id)) p.pair(`${x.type === 'refund' ? t('ফেরত', 'Returned') : x.type === 'fix' ? t('সংশোধনী', 'Correction') : t('জমা', 'Paid')}, ${METHOD(x.method)}, ${date(x.at)}`, x.type === 'refund' ? `−${num(x.amount)}` : num(x.amount), { size: 0.92 })
  p.rule().pair(t('বাকি', 'Due'), taka(Math.max(0, sum.due)), { head: true, size: 1.35 })
  for (const i of items) if (i.cloth) p.text(`${t('কাপড় গ্রহণ', 'Cloth received')}: ${i.name}, ${clothWords(i.cloth)}`, { size: 0.9 })
  if (order.bulk?.instalments?.length) { p.gap(0.4).text(t('কিস্তি', 'Instalments'), { bold: true }); for (const k of order.bulk.instalments) p.pair(date(k.day, true), taka(k.amount)) }
  if (order.note && copy === 'shop') p.text(`${t('নোট', 'Note')}: ${order.note}`, { size: 0.9 })
  if (order.token && order.status !== 'quote') { p.gap(0.6).qr(trackLink(order), p.black ? 0.5 : 0.24); p.text(t('স্ক্যান করলে অর্ডারের অবস্থা দেখা যাবে', 'Scan to see how your order stands'), { size: 0.82, align: 'center' }); if (order.pin && copy === 'customer') p.text(`${t('ডেলিভারি পিন', 'Delivery PIN')}: ${digits(order.pin)}`, { bold: true, align: 'center' }) }
  if (shop().terms) p.rule('#D5DEDC', true).text(shop().terms, { size: 0.82 })
  p.gap(0.6)
  return p.roll()
}
/** Both copies on one A4, to be cut in the middle. */
export async function memoSheet(order: Rec): Promise<HTMLCanvasElement[]> {
  const two = await Promise.all([memo(order, 'a', 'customer'), memo(order, 'a', 'shop')]), c = document.createElement('canvas'); c.width = 1748; c.height = Math.max(1240, two[0].height, two[1].height)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(two[0], 0, 0); g.drawImage(two[1], 874, 0); g.setLineDash([10, 8]); g.strokeStyle = '#8FA19E'; g.beginPath(); g.moveTo(874, 20); g.lineTo(874, c.height - 20); g.stroke(); return [c]
}
export const clothWords = (c: Rec) => [c.yards && `${inches(c.yards)} ${t('গজ', 'yards')}`, c.color, c.fault && `${t('দাগ/ছেঁড়া', 'Marks')}: ${c.fault}`].filter(Boolean).join(', ')

function sizes(p: Paper, i: Rec) {
  const g = get('garment', i.garment_id), names = new Map<string, string>((g?.fields ?? []).map((f: Rec) => [f.k, t(f.bn, f.en ?? f.bn)])), all = Object.entries((i.values ?? {}) as Record<string, number>).filter(([, v]) => v != null)
  const cols = p.black ? 2 : 3
  for (let k = 0; k < all.length; k += cols) p.cells(all.slice(k, k + cols).flatMap(([f, v], n) => [{ text: names.get(f) ?? f, at: n / cols, wide: 0.55 / cols, style: { size: 0.95 } }, { text: inches(v), at: (n + 0.55) / cols, wide: 0.39 / cols, style: { bold: true, size: 1.15, align: 'right' as const } }]), 0.15)
  p.text(`${t('মাপ', 'Measures')}: ${i.unit === 'cm' ? t('সেন্টিমিটার', 'cm') : t('ইঞ্চি', 'inches')}`, { size: 0.8, align: 'right' })
}
export const styleWords = (i: Rec) => Object.entries((i.styles ?? {}) as Record<string, string>).filter(([, v]) => v).map(([k, v]) => { const g = get('garment', i.garment_id), s = (g?.styles ?? []).find((x: Rec) => x.k === k); return `${s ? t(s.bn, s.en ?? s.bn) : k}: ${v}` }).join(', ')

/** For the table of the cutter: no name but the memo, no price. */
export async function cutting(order: Rec, items: Rec[], size: Size) {
  await ready(); const p = start(size, 874)
  p.text(`${t('কাটিং স্লিপ', 'Cutting slip')} ${order.memo}`, { head: true, size: 1.4, align: 'center' }); p.pair(`${t('ডেলিভারি', 'Delivery')}: ${date(order.due)}`, order.trial ? `${t('ট্রায়াল', 'Trial')}: ${date(order.trial)}` : '', { bold: true }).rule()
  for (const i of items) { p.text(`${i.name} × ${num(i.qty ?? 1)}${forWhom(i, order)}`, { head: true, size: 1.2 }); if (i.cloth) p.text(clothWords(i.cloth)); sizes(p, i); if (styleWords(i)) p.text(styleWords(i)); if (i.design_note) p.text(i.design_note, { bold: true }); p.rule() }
  return p.roll()
}
/** The card that goes with one garment from hand to hand: drawing, measures, who does what, and the QR that moves it on. */
export async function jobCard(order: Rec, i: Rec, size: Size) {
  await ready(); const p = start(size, 874), g = get('garment', i.garment_id), s = SHAPES[g?.shape ?? '']
  p.text(`${t('জব কার্ড', 'Job card')} ${order.memo}`, { head: true, size: 1.4, align: 'center' }); p.pair(`${i.name} × ${num(i.qty ?? 1)}`, `${t('ডেলিভারি', 'Delivery')} ${date(order.due)}`, { bold: true }).rule()
  if (s) { const wide = p.inner * (p.black ? 0.8 : 0.5); p.own(wide * 1.17, (c, x, y, w) => { c.translate(x + (w - wide) / 2, y); c.scale(wide / 360, wide / 360); c.strokeStyle = '#000'; c.lineWidth = 2.4; c.lineJoin = 'round'; c.stroke(new Path2D(s.body)); if (s.lines) { c.lineWidth = 1.6; c.stroke(new Path2D(s.lines)) } c.font = `600 19px ${'"Google Sans"'}`; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [k, m] of Object.entries(s.marks)) { const v = i.values?.[k]; if (v == null) continue; c.setLineDash([5, 4]); c.lineWidth = 1.2; c.beginPath(); c.moveTo(m.line[0], m.line[1]); c.lineTo(m.line[2], m.line[3]); c.stroke(); c.setLineDash([]); c.fillStyle = '#fff'; c.fillRect(m.at[0] - 23, m.at[1] - 12, 46, 24); c.fillStyle = '#000'; c.fillText(inches(v), m.at[0], m.at[1] + 1) } }) }
  sizes(p, i); if (styleWords(i)) p.text(styleWords(i)); if (i.design_note) p.text(i.design_note, { bold: true })
  for (const j of (i.jobs ?? []) as Rec[]) p.pair(JOB(j.job), get('worker', j.worker_id)?.name ?? '')
  p.gap(0.5).qr(`dorji:item:${i.id}`, p.black ? 0.5 : 0.22); return p.roll()
}
/** A tag for the garment itself. */
export async function qrTag(order: Rec, i: Rec, size: Size) {
  await ready(); const p = size === 'a' ? new Paper(480, false, 24, 26) : start(size)
  p.text(order.memo, { head: true, size: 1.9, align: 'center' }).text(`${i.name} × ${num(i.qty ?? 1)}`, { bold: true, align: 'center', size: 1.1 }).text(`${t('ডেলিভারি', 'Delivery')} ${date(order.due)}`, { align: 'center' }).qr(`dorji:item:${i.id}`, 0.62); return p.roll()
}
/** What a tailor gets at the end of the week, and why. */
export async function wageSlip(w: Rec, from: string, to: string, size: Size) {
  await ready(); const p = start(size, 874), all = wagesOf(w.id).filter((x) => x.at.slice(0, 10) >= from && x.at.slice(0, 10) <= to).reverse(), s = workerOf(w)
  await top(p, t('মজুরির স্লিপ', 'Wage slip')); p.pair(w.name, JOB(w.job), { bold: true, size: 1.1 }).pair(t('সময়', 'Time'), `${date(from)} – ${date(to)}`).rule()
  for (const x of all) p.pair(`${date(x.at)} ${WAGE(x.type)}${x.note ? `, ${x.note}` : ''}`, (['khoraki', 'paid', 'fine', 'cut'].includes(x.type) ? '−' : '') + num(x.amount), { size: 0.95 })
  p.rule().pair(t('এখন পাওনা', 'Owed now'), taka(s.due), { head: true, size: 1.25 }); if (s.dadon) p.pair(t('দাদন বাকি', 'Advance left'), taka(s.dadon)); p.gap(1.6).pair(t('কারিগরের সই', 'Tailor'), t('মালিকের সই', 'Owner'), { size: 0.85 }); return p.roll()
}
/** Any list or report on A4. */
export async function report(title: string, under: string, parts: { title?: string; cols: { title: string; wide: number; right?: boolean }[]; rows: (string | number)[][]; foot?: (string | number)[] }[]) {
  await ready(); const p = new Paper(1240); await top(p, title); p.text(under, { align: 'center', size: 0.9 }).gap(0.6)
  for (const x of parts) { if (x.title) p.gap(0.5).text(x.title, { head: true, size: 1.15 }); p.table(x.cols, x.rows, x.foot).gap(0.6) }
  p.text(`${date(nowIso(), true)}, ${clock(nowIso())}`, { size: 0.75, align: 'right', color: '#56686C' }); return p.pages()
}
/** Quotation, invoice, or who still has to get theirs, for a school or an office. */
export async function bulkList(order: Rec) {
  const all = bulkOf(order.id)
  return report(`${t('বিতরণের তালিকা', 'Hand-out list')} ${order.memo}`, customerName(order), [{ cols: [{ title: t('রোল', 'Roll'), wide: 0.12 }, { title: t('নাম', 'Name'), wide: 0.36 }, { title: t('শ্রেণি/বিভাগ', 'Class'), wide: 0.2 }, { title: t('সাইজ', 'Size'), wide: 0.12 }, { title: t('পেয়েছেন', 'Received'), wide: 0.2, right: true }], rows: all.map((b) => [b.roll ?? '', b.name, b.class ?? '', b.size ?? t('মাপে', 'Measured'), b.got_at ? date(b.got_at) : '________']) }])
}
