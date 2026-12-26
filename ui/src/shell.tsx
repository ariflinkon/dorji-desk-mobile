import { Banknote, BookUser, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Cloud, CloudOff, CloudUpload, HelpCircle, House, LayoutGrid, Menu, Plus, QrCode, Settings as Gear, Users } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { allReady, customerName, find, itemsOf, lateOrders, openOrders, STAGE, stagesOn, sumOf } from './lib/books'
import { stageOf, type Stage } from './lib/calc'
import { brand, keep } from './lib/env'
import { back, go, useRoute } from './lib/route'
import { boot, get, isDesk, isHead, isOwner, list, shop, sync, type Rec, useStore } from './lib/store'
import { move } from './lib/work'
import { date, digits, near, num, taka, t, today } from './lib/words'
import { LoadCalendar } from './parts/calendar'
import { Bolt, Hanger, Shears, Spool, Thread } from './parts/icons'
import { Logo } from './parts/logo'
import { OrderTag, StageIcon } from './parts/order'
import { Empty, Find, Loading, Note } from './parts/ui'
import { Bulk, BulkPage } from './pages/bulk'
import { Catalogue } from './pages/catalogue'
import { CustomerPage, Customers } from './pages/customers'
import { MeasurePage } from './pages/measure'
import { Money } from './pages/money'
import { NewOrder } from './pages/neworder'
import { OrderPage } from './pages/order'
import { Scan } from './pages/scan'
import { Season } from './pages/season'
import { sections, Settings, syncWords } from './pages/settings'
import { Stock, StockPage } from './pages/stock'
import { Appointments, Notices, Orders, PhoneHome, WorkLists } from './pages/work'
import { WorkerPage, Workers } from './pages/workers'

type Place = { to: string; name: string; icon: ComponentType<{ size?: number }>; show: boolean; gap?: boolean }
const places = (): Place[] => [
  { to: '/', name: t('হোম', 'Home'), icon: House, show: true }, { to: '/orders', name: t('অর্ডার', 'Orders'), icon: ClipboardList, show: true }, { to: '/customers', name: t('কাস্টমার ও মাপ', 'Customers and measures'), icon: BookUser, show: true }, { to: '/work', name: t('কাজের তালিকা', 'Work lists'), icon: Shears, show: true }, { to: '/workers', name: t('কারিগর ও মজুরি', 'Tailors and wages'), icon: Users, show: isHead() },
  { to: '/money', name: t('টাকার হিসাব', 'Money'), icon: Banknote, show: isDesk(), gap: true }, { to: '/season', name: t('ঈদ ও সিজন', 'Eid and season'), icon: CalendarDays, show: true }, { to: '/bulk', name: t('ইউনিফর্ম ও বাল্ক', 'Uniforms and bulk'), icon: Bolt, show: isDesk() && boot?.may?.bulk !== false }, { to: '/catalogue', name: t('ডিজাইন ক্যাটালগ', 'Designs'), icon: Hanger, show: true }, { to: '/stock', name: t('কাপড় ও স্টক', 'Cloth and stock'), icon: Spool, show: isDesk() && !!boot?.may?.stock && shop().use_stock !== false },
  { to: '/scan', name: t('QR স্ক্যান', 'Scan'), icon: QrCode, show: true, gap: true }, { to: '/settings', name: t('সেটিংস', 'Settings'), icon: Gear, show: true }, { to: '/settings/help', name: t('সাহায্য', 'Help'), icon: HelpCircle, show: true },
]
const nameOf = (p: string[]): string => {
  const [a, b] = p
  if (a === 'orders' && b) return get('order', b)?.memo ?? t('অর্ডার', 'Order')
  if (a === 'customers' && b) return get('customer', b)?.name ?? t('কাস্টমার', 'Customer')
  if (a === 'workers' && b) return get('worker', b)?.name ?? t('কারিগর', 'Tailor')
  if (a === 'stock' && b) return get('stock', b)?.name ?? t('মাল', 'Goods')
  if (a === 'bulk' && b) return get('order', b)?.memo ?? t('বাল্ক অর্ডার', 'Bulk order')
  if (a === 'settings' && b) return sections().find((s) => s.k === b)?.name ?? t('সেটিংস', 'Settings')
  return ({ new: t('নতুন অর্ডার', 'New order'), measure: t('মাপ নেওয়া', 'Measures'), more: t('আরও', 'More'), news: t('খবর', 'News') } as Record<string, string>)[a] ?? places().find((x) => x.to === `/${a ?? ''}`)?.name ?? ''
}
const Closed = () => <Empty title={t('এই পাতা আপনার জন্য খোলা নেই', 'This page is not open to you')} text={t('দরকার হলে মালিককে বলুন।', 'Ask the owner if you need it.')} />

function Page({ parts: [a, b, c], query }: { parts: string[]; query: URLSearchParams }) {
  const tab = query.get('tab') ?? undefined
  switch (a) {
    case undefined: return <PhoneHome />
    case 'orders': return b ? <OrderPage key={b} id={b} fresh={query.has('new')} /> : <Orders />
    case 'new': return isDesk() ? <NewOrder key={query.toString()} query={query} /> : <Closed />
    case 'customers': return b ? <CustomerPage key={b} id={b} /> : <Customers />
    case 'measure': return <MeasurePage key={`${b}${c ?? ''}`} person={b} garment={c} />
    case 'work': return <WorkLists key={tab} first={tab} />
    case 'workers': return !isHead() ? <Closed /> : b ? <WorkerPage key={b} id={b} /> : <Workers key={tab} tab={tab} />
    case 'money': return isDesk() ? <Money key={tab} first={tab} /> : <Closed />
    case 'season': return <Season key={tab} first={tab} />
    case 'stock': return !isDesk() ? <Closed /> : b ? <StockPage key={b} id={b} /> : <Stock key={tab} first={tab} />
    case 'catalogue': return <Catalogue key={tab} first={tab} />
    case 'bulk': return !isDesk() ? <Closed /> : b ? <BulkPage key={b} id={b} /> : <Bulk />
    case 'scan': return <Scan />
    case 'news': return <Notices />
    case 'settings': return <Settings key={b} section={b} query={query} />
    case 'more': return <More />
    default: return <Empty title={t('এই ঠিকানায় কিছু নেই', 'Nothing at this address')}><button className="btn" onClick={() => go('/')}>{t('হোমে যান', 'Go home')}</button></Empty>
  }
}
function More() { return <div className="stack"><div className="list flush">{places().filter((p) => p.show && !['/', '/orders', '/workers'].includes(p.to)).map((p) => <button key={p.to} className="line" onClick={() => go(p.to)}><p.icon size={22} /><span className="grow">{p.name}</span><ChevronRight size={18} className="soft" /></button>)}</div><p className="soft small center">{boot?.me.name}, {shop().name}</p></div> }
const Notes = () => <>{boot && !boot.running && <button style={{ width: '100%', marginBottom: 14 }} onClick={() => isOwner() && go('/settings/package')}><Note kind="warn">{t('প্যাকেজের মেয়াদ শেষ। পুরনো সব দেখা যাবে, নতুন অর্ডার বন্ধ।', 'The package has ended. You can see everything, new orders are off.')}{isOwner() && <b> {t('নবায়ন করুন', 'Renew')}</b>}</Note></button>}{sync.state === 'signedout' && <div style={{ marginBottom: 14 }}><Note kind="bad">{t('নিরাপত্তার জন্য আবার ঢুকতে হবে। এই ফোনের লেখা হারায়নি।', 'Please sign in again. Nothing on this phone is lost.')} <button className="strong" style={{ textDecoration: 'underline' }} onClick={() => dispatchEvent(new Event('dorji:door'))}>{t('ঢুকুন', 'Sign in')}</button></Note></div>}</>
function SyncMark({ words }: { words?: boolean }) { const I = sync.state === 'offline' || sync.state === 'signedout' ? CloudOff : sync.waiting + sync.files ? CloudUpload : Cloud; return <button className={words ? 'btn low bare' : 'icon-btn'} onClick={() => go('/settings/sync')} aria-label={syncWords()} title={syncWords()}><I size={words ? 19 : 22} />{words && <span>{syncWords()}</span>}{sync.problems.length > 0 && <b className="mark bad" style={words ? undefined : { color: '#fff' }}>!</b>}</button> }

// ------------------------------------------------------------------ the phone
export function PhoneShell() {
  useStore()
  const r = useRoute(), [a, b] = r.parts, top = !a || (['orders', 'workers', 'more', 'work'].includes(a) && !b), bare = a === 'new' || a === 'measure', here = !a ? '/' : a === 'orders' ? '/orders' : a === 'workers' || (a === 'work' && !isHead()) ? 'work' : 'more'
  const third: [string, string, ComponentType<{ size?: number }>] = isHead() ? ['/workers', t('কারিগর', 'Tailors'), Users] : ['/work', t('কাজ', 'Work'), Shears]
  const tab = (to: string, name: string, Icon: ComponentType<{ size?: number }>, on: boolean) => <button key={to} aria-current={on ? 'page' : undefined} onClick={() => go(to)}><Icon size={24} /><span>{name}</span></button>
  return <div className={`phone${bare ? ' no-nav' : ''}`}><header className={`bar${top ? '' : ' back'}`}>{top ? <Logo size={32} back="rgb(255 255 255 / 0.16)" /> : <button className="icon-btn" onClick={() => back(a === 'settings' && b ? '/settings' : a === 'settings' || !b ? '/more' : `/${a}`)} aria-label={t('ফিরে যান', 'Back')}><ChevronLeft /></button>}<h1 style={top ? { marginLeft: 8 } : undefined}>{a ? nameOf(r.parts) : shop().name ?? t(brand.name, brand.name_en)}</h1><SyncMark /></header><main><Notes /><Page parts={r.parts} query={r.query} /></main>
    {!bare && <nav aria-label={t('মেনু', 'Menu')}>{tab('/', t('হোম', 'Home'), House, here === '/')}{tab('/orders', t('অর্ডার', 'Orders'), ClipboardList, here === '/orders')}{isDesk() ? <button className="new" onClick={() => go('/new')}><span><Plus size={32} strokeWidth={2.5} /></span><span>{t('নতুন অর্ডার', 'New order')}</span></button> : <button className="new" onClick={() => go('/scan')}><span><QrCode size={28} /></span><span>{t('স্ক্যান', 'Scan')}</span></button>}{tab(third[0], third[1], third[2], here === 'work')}{tab('/more', t('আরও', 'More'), Menu, here === 'more')}</nav>}</div>
}

// ------------------------------------------------------------------ the desk
export function DeskShell() {
  useStore()
  const r = useRoute(), [a, b] = r.parts, [slim, setSlim] = useState(keep.get<boolean>('slim') ?? false), [q, setQ] = useState(''), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); box.current?.querySelector('input')?.focus(); return }
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || document.querySelector('dialog[open]')) return
      if (e.key === '/') { e.preventDefault(); box.current?.querySelector('input')?.focus() } else if (e.code === 'KeyN' && isDesk()) { e.preventDefault(); go('/new') }
    }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  useEffect(() => setQ(''), [r.at])
  const at = `/${a ?? ''}`, full = !a || a === 'orders' || a === 'customers'
  return <div className={`desk${slim ? ' slim' : ''}`}><nav className="side" aria-label={t('মেনু', 'Menu')}><div className="who"><Logo size={40} back="rgb(255 255 255 / 0.14)" /><div style={{ minWidth: 0 }}><b className="wrap" style={{ fontFamily: 'var(--head)', lineHeight: 1.5, display: 'block' }}>{shop().name}</b><span className="small">{boot?.me.name}</span></div></div>
    <ul>{places().filter((p) => p.show).flatMap((p) => [p.gap && <li className="gap" key={`${p.to}-`} />, <li key={p.to}><button title={slim ? p.name : undefined} aria-label={p.name} aria-current={(p.to === '/settings/help' ? r.at === p.to : p.to === at && r.at !== '/settings/help') ? 'page' : undefined} onClick={() => go(p.to)}><p.icon size={21} /><span>{p.name}</span></button></li>])}</ul>
    <button className="fold" onClick={() => { keep.set('slim', !slim); setSlim(!slim) }} aria-label={slim ? t('মেনু বড় করুন', 'Open the menu') : t('মেনু ছোট করুন', 'Fold the menu')} title={slim ? t('মেনু বড় করুন', 'Open the menu') : t('মেনু ছোট করুন', 'Fold the menu')}>{slim ? <ChevronRight size={22} /> : <ChevronLeft size={22} />}</button></nav>
    <div className="room"><header className="top"><h1>{full ? places().find((p) => p.to === at)?.name : nameOf(r.parts)}</h1><SyncMark words /><div ref={box} style={{ position: 'relative', flex: 1, maxWidth: 460, marginLeft: 'auto' }}><Find value={q} on={setQ} hint={t('নাম, মোবাইল বা মেমো খুঁজুন', 'Search name, mobile or memo')} />{!q && <kbd style={{ position: 'absolute', right: 12, top: '50%', translate: '0 -50%' }}>/</kbd>}{q && <Hits q={q} close={() => setQ('')} />}</div>{isDesk() && <button className="btn go" onClick={() => go('/new')} disabled={!boot?.running}><Plus size={21} />{t('নতুন অর্ডার', 'New order')}<kbd>N</kbd></button>}</header>
      <main className={full ? 'full' : ''}>{!full && <Notes />}{!a ? <Board /> : a === 'orders' ? <Split left={<Orders open={b} />} right={b ? <OrderPage key={b} id={b} fresh={r.query.has('new')} /> : null} none={t('বাঁ পাশ থেকে একটি অর্ডার বাছুন', 'Choose an order on the left')} /> : a === 'customers' ? <Split left={<Customers open={b} split />} right={b ? <CustomerPage key={b} id={b} /> : null} none={t('বাঁ পাশ থেকে একজন কাস্টমার বাছুন', 'Choose a customer on the left')} /> : <Page parts={r.parts} query={r.query} />}</main></div></div>
}
function Split({ left, right, none }: { left: ReactNode; right: ReactNode; none: string }) { return <div className="split"><div className="left"><Notes />{left}</div><div className="open">{right ?? <Empty title={none} text={t('ওপরের খোঁজার ঘরে মেমো, নাম বা মোবাইল লিখেও পাওয়া যায়।', 'Or type a memo, name or number in the search above.')} />}</div></div> }
function Hits({ q, close }: { q: string; close: () => void }) {
  const h = find(q, 7), rows = [...h.orders.map((o) => ({ id: o.id, to: `/orders/${o.id}`, a: `${o.memo}, ${customerName(o)}`, b: near(o.due) })), ...h.customers.map((c) => ({ id: c.id, to: `/customers/${c.id}`, a: c.name, b: c.phone ? digits(c.phone) : '' }))], [n, setN] = useState(0)
  useEffect(() => setN(0), [q])
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'ArrowDown') { e.preventDefault(); setN((x) => Math.min(rows.length - 1, x + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setN((x) => Math.max(0, x - 1)) } else if (e.key === 'Enter' && rows[n]) go(rows[n].to); else if (e.key === 'Escape') close() }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) })
  return <div className="paper hits">{rows.length ? rows.map((x, i) => <button key={x.id} className="line" aria-current={i === n} onClick={() => go(x.to)}><span className="grow">{x.a}</span><span className="soft small num">{x.b}</span></button>) : <p className="soft" style={{ padding: 14 }}>{t('কিছু পাওয়া যায়নি।', 'Nothing found.')}</p>}</div>
}

/** Every garment that is being made, under the step where it is. A piece can be dragged, or moved with the arrow keys. */
function Board() {
  const [over, setOver] = useState<string | null>(null), [day, setDay] = useState(today()), all = openOrders(), pieces = all.flatMap((o) => itemsOf(o.id).map((i) => ({ o, i }))), on = stagesOn(), steps = ['new', 'cut', 'sew', 'hand', 'iron', 'trial', 'alter', 'ready'].filter((s) => on.includes(s) || pieces.some(({ i }) => stageOf(i) === s)), that = all.filter((o) => o.due === day), trials = all.filter((o) => o.trial === day), late = lateOrders().filter((o) => !allReady(o)), asks = list('appointment').filter((x) => x.state === 'new' && x.at?.slice(0, 10) === day)
  if (sync.first && !list('garment').length) return <Loading text={t('দোকানের খাতা আনা হচ্ছে…', 'Fetching the books…')} />
  const put = (id: string, s: string) => { const i = get('item', id); if (i && stageOf(i) !== s) move(i, s as Stage) }
  return <div className="home">{pieces.length ? <div className="board">{steps.map((s, n) => { const mine = pieces.filter(({ i }) => stageOf(i) === s); return <section key={s} className={over === s ? 'over' : ''} onDragOver={(e) => { e.preventDefault(); setOver(s) }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); put(e.dataTransfer.getData('text/plain'), s) }}><h2><span className="row tight"><StageIcon stage={s} />{STAGE(s)}</span><span className="num">{num(mine.reduce((x, { i }) => x + (i.qty ?? 1), 0))}</span></h2>
    {mine.slice(0, 60).map(({ o, i }) => <button key={i.id} className={`piece${o.due < today() && s !== 'ready' ? ' late' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', i.id)} onClick={() => go(`/orders/${o.id}`)} onKeyDown={(e) => { if (e.key === 'ArrowRight' && steps[n + 1]) { e.preventDefault(); put(i.id, steps[n + 1]) } else if (e.key === 'ArrowLeft' && n) { e.preventDefault(); put(i.id, steps[n - 1]) } }}><b className="row tight wrap"><Thread group={i.group} size={16} />{i.name}{(i.qty ?? 1) > 1 && ` × ${num(i.qty)}`}</b><span className="small wrap">{o.memo}, {customerName(o)}</span><span className={`small ${o.due < today() ? 'bad' : 'soft'}`}>{near(o.due)}{(i.jobs ?? []).filter((j: Rec) => !j.done_at).slice(0, 1).map((j: Rec) => `, ${get('worker', j.worker_id)?.name ?? ''}`)}</span></button>)}{mine.length > 60 && <button className="btn low wide" onClick={() => go(`/work?tab=${s}`)}>{t(`আরও ${num(mine.length - 60)}টি`, `${mine.length - 60} more`)}</button>}</section> })}</div>
    : <Empty icon={LayoutGrid} title={t('বোর্ডে এখনো কোনো কাজ নেই', 'Nothing on the board yet')} text={t('অর্ডার নিলেই পোশাকগুলো এখানে ধাপ অনুযায়ী সাজানো থাকবে। টেনে এক ধাপ থেকে আরেক ধাপে নেওয়া যায়।', 'Take an order and its garments stand here by step. Drag them from one step to the next.')}>{isDesk() && <button className="btn go" onClick={() => go('/new')}><Plus size={20} />{t('প্রথম অর্ডার নিন', 'Take the first order')}</button>}</Empty>}
    <aside className="stack"><Notes /><h2>{t('ডেলিভারির ক্যালেন্ডার', 'Deliveries')}</h2><LoadCalendar value={day} on={setDay} past /><section className="stack tight"><h3>{day === today() ? t('আজ', 'Today') : date(day)}: {t(`${num(that.length)}টি ডেলিভারি`, `${that.length} deliveries`)}{trials.length > 0 && t(`, ${num(trials.length)}টি ট্রায়াল`, `, ${trials.length} trials`)}</h3>{[...that, ...trials.filter((o) => !that.includes(o))].slice(0, 20).map((o) => <OrderTag key={o.id} order={o} on={() => go(`/orders/${o.id}`)} />)}{isDesk() && that.length > 0 && <p className="small">{t('এই দিনে বাকি আদায়', 'To collect')}: <b className="num">{taka(that.reduce((x, o) => x + Math.max(0, sumOf(o).due), 0))}</b></p>}{asks.length > 0 && <Appointments rows={asks} />}</section>{late.length > 0 && <section className="stack tight"><h3 className="bad">{t(`দেরি হয়ে গেছে: ${num(late.length)}টি`, `Late: ${late.length}`)}</h3>{late.slice(0, 6).map((o) => <OrderTag key={o.id} order={o} on={() => go(`/orders/${o.id}`)} />)}</section>}<Notices short /></aside></div>
}
