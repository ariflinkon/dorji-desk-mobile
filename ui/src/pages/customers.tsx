import { BookUser, CalendarPlus, ChevronRight, Contact, MapPin, MessageCircle, Pencil, Phone, Plus, Ruler, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { customerDue, find, garmentName, lastMeasure, measuresOf, ordersOf, peopleOf } from '../lib/books'
import { METHODS } from '../lib/calc'
import { canContact, contact } from '../lib/native'
import { go } from '../lib/route'
import { add, boot, get, isDesk, isHead, list, remove, save, type Rec, useStore } from '../lib/store'
import { call, EVENT, EVENTS, message, send, type Event } from '../lib/texts'
import { cleanPhone, date, digits, num, nowIso, phoneOk, taka, t } from '../lib/words'
import { Thread } from '../parts/icons'
import { Ladies } from '../parts/lock'
import { Head, OrderTag } from '../parts/order'
import { Ask, Empty, Find, Many, Num, Pick, Shots, sure, Text, toast } from '../parts/ui'
import { METHOD } from '../lib/books'

const TAGS = (): [string, string][] => [['regular', t('নিয়মিত', 'Regular')], ['vip', t('ভিআইপি', 'VIP')], ['debtor', t('বাকিদার', 'Owes often')]]
export const tagName = (k: string) => TAGS().find((x) => x[0] === k)?.[1] ?? k

export function CustomerForm({ row, close, done, start }: { row?: Rec; close: () => void; done?: (c: Rec) => void; start?: string }) {
  const [v, setV] = useState({ name: row?.name ?? (start && !/\d/.test(start) ? start : ''), phone: row?.phone ?? (start && /\d/.test(start) ? cleanPhone(start) : ''), address: row?.address ?? '', note: row?.note ?? '', tags: (row?.tags ?? []) as string[], gender: row?.gender ?? '', opening: (row?.opening ?? null) as number | null, photo: row?.photo ? [row.photo] : ([] as string[]) }), [more, setMore] = useState(!!row)
  const twin = v.phone && phoneOk(v.phone) ? list('customer').find((c) => c.phone === cleanPhone(v.phone) && c.id !== row?.id) : null
  const ok = () => {
    if (!v.name.trim()) { toast(t('নাম লিখুন।', 'Write the name.'), true); return }
    if (v.phone && !phoneOk(v.phone)) { toast(t('মোবাইল নম্বর ১১ সংখ্যার হবে।', 'A mobile number has 11 digits.'), true); return }
    const c = save('customer', row, { name: v.name.trim(), phone: v.phone ? cleanPhone(v.phone) : null, address: v.address || null, note: v.note || null, tags: v.tags.length ? v.tags : null, gender: v.gender || null, opening: v.opening, photo: v.photo[0] ?? null })
    if (!row) add('person', { customer_id: c.id, name: c.name, gender: c.gender })
    else { const self = peopleOf(c.id).find((p) => !p.relation); if (self && self.name === row.name && c.name !== row.name) save('person', self, { name: c.name }) }
    toast(t('সেভ হয়েছে', 'Saved')); close(); done?.(c)
  }
  return <Ask title={row ? t('কাস্টমারের তথ্য', 'Customer') : t('নতুন কাস্টমার', 'New customer')} close={close} foot={<button className="btn go" onClick={ok}>{t('সেভ করুন', 'Save')}</button>}>
    {!row && canContact() && <button className="btn" onClick={() => void contact().then((c) => c && setV({ ...v, name: c.name, phone: cleanPhone(c.phone) }))}><Contact size={20} />{t('ফোনের কন্টাক্ট থেকে', 'From contacts')}</button>}
    <Text label={t('নাম', 'Name')} value={v.name} on={(name) => setV({ ...v, name })} auto={!row} max={80} /><Text label={t('মোবাইল', 'Mobile')} mode="tel" value={digits(v.phone)} on={(phone) => setV({ ...v, phone: cleanPhone(phone) })} max={18} />
    {twin && <button className="note warn" onClick={() => { close(); if (done) done(twin); else go(`/customers/${twin.id}`) }}><Users size={20} /><span>{t(`এই নম্বরে ${twin.name} আছেন। তাঁর খাতা খুলুন, পরিবারের আর কেউ হলে সেখানে যোগ করুন।`, `${twin.name} has this number. Open that page and add family there.`)}</span></button>}
    <Pick label={t('কে', 'Who')} value={v.gender} on={(gender) => setV({ ...v, gender })} of={[['m', t('পুরুষ', 'Man')], ['f', t('মহিলা', 'Woman')]]} />
    {more ? <><Text label={t('ঠিকানা', 'Address')} value={v.address} on={(address) => setV({ ...v, address })} long /><Many label={t('ট্যাগ', 'Tags')} value={v.tags} on={(tags) => setV({ ...v, tags })} of={TAGS()} /><Num label={t('আগের খাতার বাকি', 'Owed from the old book')} money value={v.opening} on={(opening) => setV({ ...v, opening })} /><Text label={t('নোট', 'Note')} value={v.note} on={(note) => setV({ ...v, note })} long /><Shots label={t('কাস্টমারের ছবি', 'Picture')} ids={v.photo} on={(photo) => setV({ ...v, photo })} most={1} /></> : <button className="btn bare" onClick={() => setMore(true)}>{t('ঠিকানা, ট্যাগ, আগের বাকি যোগ করুন', 'Add address, tags, old debt')}</button>}</Ask>
}
export function PersonForm({ customer, row, close, done }: { customer: Rec; row?: Rec; close: () => void; done?: (p: Rec) => void }) {
  const [name, setName] = useState(row?.name ?? ''), [relation, setRelation] = useState(row?.relation ?? ''), [gender, setGender] = useState(row?.gender ?? '')
  return <Ask title={t('পরিবারের সদস্য', 'Family member')} close={close} foot={<button className="btn go" onClick={() => { if (!name.trim()) { toast(t('নাম লিখুন।', 'Write the name.'), true); return } const p = save('person', row, { customer_id: customer.id, name: name.trim(), relation: relation || null, gender: gender || null }); close(); done?.(p) }}>{t('সেভ করুন', 'Save')}</button>}>
    <Text label={t('নাম', 'Name')} value={name} on={setName} auto max={80} /><Pick label={t('সম্পর্ক', 'Relation')} value={relation} on={setRelation} of={(['স্ত্রী', 'স্বামী', 'ছেলে', 'মেয়ে', 'বাবা', 'মা', 'ভাই', 'বোন', 'অন্য'] as const).map((r, i) => [r, t(r, ['Wife', 'Husband', 'Son', 'Daughter', 'Father', 'Mother', 'Brother', 'Sister', 'Other'][i])])} /><Pick label={t('কে', 'Who')} value={gender} on={setGender} of={[['m', t('পুরুষ', 'Male')], ['f', t('মহিলা', 'Female')]]} /></Ask>
}

export function CustomerRow({ c, on, here }: { c: Rec; on: () => void; here?: boolean }) {
  const due = isDesk() ? customerDue(c) : 0
  return <button className="line" onClick={on} aria-current={here}><span className="grow"><b className="wrap">{c.name}</b><span className="soft small row tight">{c.phone && <span className="num">{digits(c.phone)}</span>}{(c.tags ?? []).map((k: string) => <span key={k}>{tagName(k)}</span>)}</span></span>{due > 0 ? <span className="bad small num">{t('বাকি', 'Due')} {taka(due)}</span> : null}<ChevronRight size={18} className="soft" /></button>
}
export function Customers({ open, split }: { open?: string; split?: boolean }) {
  useStore()
  const [q, setQ] = useState(''), [only, setOnly] = useState('all'), [fresh, setFresh] = useState(false)
  const all = list('customer'), shown = useMemo(() => (q ? find(q, 100).customers : all.filter((c) => only === 'all' || (only === 'due' ? customerDue(c) > 0 : (c.tags ?? []).includes(only)))).sort((a, b) => (only === 'due' ? customerDue(b) - customerDue(a) : a.name.localeCompare(b.name, 'bn'))).slice(0, 200), [q, only, all.length, open])
  return <div className="stack"><div className="row tight"><div className="grow"><Find value={q} on={setQ} hint={t('নাম, মোবাইল বা মেমো', 'Name, mobile or memo')} /></div>{isDesk() && <button className="btn main" onClick={() => setFresh(true)}><UserPlus size={20} />{t('নতুন', 'New')}</button>}</div>
    {isDesk() && !q && <Pick value={only} on={setOnly} of={[['all', t(`সবাই ${num(all.length)}`, `All ${all.length}`)], ['due', t('বাকি আছে', 'Owing')], ...TAGS()]} />}
    {q && find(q).orders.map((o) => <OrderTag key={o.id} order={o} on={() => go(`/orders/${o.id}`)} />)}
    {shown.length ? <div className={`list${split ? '' : ' flush'}`}>{shown.map((c) => <CustomerRow key={c.id} c={c} here={c.id === open} on={() => go(`/customers/${c.id}`)} />)}</div> : <Empty icon={BookUser} title={q ? t('কাউকে পাওয়া যায়নি', 'Nobody found') : t('এখনো কোনো কাস্টমার নেই', 'No customers yet')} text={q ? t('নামের বানান বা নম্বর মিলিয়ে দেখুন।', 'Check the spelling or the number.') : t('প্রথম অর্ডার নেওয়ার সময়ই কাস্টমার যোগ হয়ে যাবে।', 'They are added with the first order.')}>{isDesk() && <button className="btn" onClick={() => setFresh(true)}><Plus size={20} />{t('কাস্টমার যোগ করুন', 'Add a customer')}</button>}</Empty>}
    {fresh && <CustomerForm start={q} close={() => setFresh(false)} done={(c) => go(`/customers/${c.id}`)} />}</div>
}

export function CustomerPage({ id }: { id: string }) {
  useStore()
  const c = get('customer', id), [form, setForm] = useState<'edit' | 'person' | 'pay' | 'text' | null>(null), [person, setPerson] = useState<Rec | null>(null)
  if (!c) return <Empty title={t('কাস্টমার পাওয়া যায়নি', 'Customer not found')} />
  const people = peopleOf(id), orders = ordersOf(id), due = isDesk() ? customerDue(c) : 0, last = orders.find((o) => o.type !== 'bulk' && o.status !== 'quote')
  return <div className="stack loose page slim-page">
    <section className="paper stack"><div className="row top between"><div className="grow"><h1 className="wrap">{c.name}</h1>{c.phone && <p className="num">{digits(c.phone)}</p>}{c.address && <p className="soft row tight"><MapPin size={16} />{c.address}</p>}{(c.tags ?? []).length > 0 && <p className="small strong">{c.tags.map(tagName).join(', ')}</p>}{c.note && <p className="soft pre">{c.note}</p>}</div>{c.photo && <Shots ids={[c.photo]} />}{isDesk() && <button className="icon-btn" onClick={() => setForm('edit')} aria-label={t('বদলান', 'Edit')}><Pencil size={20} /></button>}</div>
      {isDesk() && <><div className="row between"><span>{due < 0 ? t('অগ্রিম জমা', 'Paid ahead') : t('মোট বাকি', 'Total due')}</span><span className={`big num ${due > 0 ? 'bad' : 'good'}`}>{taka(Math.abs(due))}</span></div>
        <div className="row flow tight">{c.phone && <button className="btn" onClick={() => call(c.phone)}><Phone size={19} />{t('কল', 'Call')}</button>}{c.phone && <button className="btn" onClick={() => setForm('text')}><MessageCircle size={19} />{t('মেসেজ', 'Message')}</button>}{due > 0 && <button className="btn main" onClick={() => setForm('pay')}>{t('বাকি জমা নিন', 'Take payment')}</button>}</div></>}</section>
    {isDesk() && <div className="row flow"><button className="btn go grow" onClick={() => go(`/new?customer=${id}`)}><Plus size={20} />{t('নতুন অর্ডার', 'New order')}</button>{last && <button className="btn grow" onClick={() => go(`/new?repeat=${last.id}`)}><CalendarPlus size={20} />{t('আগেরটাই আবার', 'Same as last time')}</button>}</div>}
    <section><Head title={t('মাপের খাতা', 'Measure book')}>{isDesk() && <button className="btn low" onClick={() => { setPerson(null); setForm('person') }}><UserPlus size={18} />{t('পরিবারের কেউ', 'Family')}</button>}</Head>
      <div className="list flush">{people.map((p) => { const mine = [...new Set(measuresOf(id).filter((m) => m.person_id === p.id).map((m) => m.garment_id as string))]; return <div className="line" key={p.id}><div className="grow"><button className="strong" onClick={() => { if (!isDesk()) return; setPerson(p); setForm('person') }}>{p.name}{p.relation && <span className="soft"> ({p.relation})</span>}</button><div className="row flow tight" style={{ marginTop: 6 }}>{mine.map((g) => <button key={g} className="btn low" onClick={() => go(`/measure/${p.id}/${g}`)}><Thread group={get('garment', g)?.group} size={16} />{garmentName(get('garment', g))}<small className="soft">{date(lastMeasure(p.id, g)?.at)}</small></button>)}<button className="btn low" onClick={() => go(`/measure/${p.id}`)}><Ruler size={17} />{t('মাপ নিন', 'Measure')}</button></div></div></div> })}</div></section>
    {isDesk() && <section className="paper"><Ladies when={c.gender === 'f'}><Shots label={t('পুরনো খাতার পাতা', 'Pages of the old book')} ids={c.pages} on={(pages) => save('customer', c, { pages })} most={20} /></Ladies></section>}
    <section className="stack tight"><Head title={t('অর্ডার', 'Orders')} />{orders.length ? orders.map((o) => <OrderTag key={o.id} order={o} on={() => go(`/orders/${o.id}`)} />) : <p className="soft">{t('এখনো কোনো অর্ডার নেই।', 'No orders yet.')}</p>}</section>
    {isHead() && !orders.length && <button className="btn danger" onClick={async () => { if (await sure(t(`${c.name}-এর তথ্য মুছবেন?`, `Delete ${c.name}?`), t('মুছুন', 'Delete'), t('মাপ ও ছবিও আর দেখা যাবে না।', 'Measures and pictures go too.'), true)) { remove(c); go('/customers', true) } }}>{t('কাস্টমার মুছুন', 'Delete customer')}</button>}
    {form === 'edit' && <CustomerForm row={c} close={() => setForm(null)} />}{form === 'person' && <PersonForm customer={c} row={person ?? undefined} close={() => setForm(null)} />}{form === 'pay' && <PayDue customer={c} due={due} close={() => setForm(null)} />}{form === 'text' && <SendText customer={c} order={last} close={() => setForm(null)} />}</div>
}
/** Money for old debt goes to the oldest orders first; what is left stays with the customer. */
export function PayDue({ customer, due, close }: { customer: Rec; due: number; close: () => void }) {
  const [amount, setAmount] = useState<number | null>(due), [method, setMethod] = useState<string>('cash')
  const ok = async () => {
    if (!amount || amount <= 0) { toast(t('কত টাকা, লিখুন।', 'Write the amount.'), true); return }
    let left = amount; const { sumOf } = await import('../lib/books')
    for (const o of ordersOf(customer.id).slice().reverse()) { const d = o.status === 'quote' ? 0 : sumOf(o).due; if (d <= 0 || left <= 0) continue; const part = Math.min(d, left); add('payment', { type: 'in', order_id: o.id, customer_id: customer.id, method, amount: part, at: nowIso() }); left = Math.round((left - part) * 100) / 100 }
    if (left > 0) add('payment', { type: 'in', customer_id: customer.id, method, amount: left, at: nowIso() })
    toast(t(`${taka(amount)} জমা হয়েছে`, `${taka(amount)} received`)); close()
  }
  return <Ask title={t('বাকি জমা', 'Payment')} close={close} foot={<button className="btn go" onClick={() => void ok()}>{t('জমা নিন', 'Receive')}</button>}><Num label={t('টাকা', 'Amount')} money value={amount} on={setAmount} auto /><Pick label={t('কীভাবে দিলেন', 'How')} value={method} on={setMethod} of={METHODS.map((m) => [m as string, METHOD(m)])} /></Ask>
}
/** Opens the shop's own WhatsApp or SMS with the words ready. */
export function SendText({ customer, order, close, event }: { customer: Rec; order?: Rec; close: () => void; event?: Event }) {
  const [e, setE] = useState<Event>(event ?? (customerDue(customer) > 0 ? 'due' : 'offer')), can = EVENTS.filter((x) => order || x === 'due' || x === 'offer')
  return <Ask title={t(`${customer.name}-কে মেসেজ`, `Message to ${customer.name}`)} close={close} foot={customer.phone ? <><button className="btn" onClick={() => { send('sms', e, customer, order); close() }}>SMS</button>{boot?.share !== false && <button className="btn main" onClick={() => { send('whatsapp', e, customer, order); close() }}><MessageCircle size={20} />{t('WhatsApp-এ শেয়ার', 'WhatsApp')}</button>}</> : undefined}>
    <Pick value={e} on={setE} of={can.map((x) => [x, EVENT(x)])} /><p className="paper pre wrap">{message(e, customer, order)}</p>{!customer.phone && <p className="bad">{t('এই কাস্টমারের মোবাইল নম্বর নেই।', 'This customer has no number.')}</p>}<p className="soft small">{t('লেখাটা সেটিংস থেকে বদলানো যায়।', 'You can change these words in Settings.')}</p></Ask>
}
