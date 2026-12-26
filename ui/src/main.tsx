import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './design/base.css'
import './design/app.css'
import { ask, ApiError, words } from './lib/api'
import { allReady, itemsOf, openOrders } from './lib/books'
import { APP, BASE, brand, keep, setBrand, type Brand } from './lib/env'
import { wear } from './lib/look'
import { leaveApp, openApp, openOutside, remind, shown } from './lib/native'
import { back, canBack, go, useRoute } from './lib/route'
import { boot, isDesk, setBoot, shop, start, storeVersion, stop, syncNow, type Boot, useStore } from './lib/store'
import { addDays, num, t, today } from './lib/words'
import { Hanger } from './parts/icons'
import { Logo } from './parts/logo'
import { Guard } from './parts/lock'
import { Empty, Loading, Overlays, toast, Trouble } from './parts/ui'
import { Door, ownerBack } from './pages/door'
import { Karigar } from './pages/karigar'
import { ShowroomPage, TrackPage } from './pages/public'
import { ScanBox } from './pages/scan'
import { leave } from './pages/settings'
import { DeskShell, PhoneShell } from './shell'

type Where = 'wait' | 'door' | 'in' | Error
let show: (w: Where) => void = () => {}
/** What the app needs to start comes from the server, or from the last time when there is no internet. */
async function open() {
  const kept = keep.get<Boot>('boot')
  const fresh = ask<Boot & { brand: Brand }>('boot').then(({ brand: b, ...next }) => { setBrand(b); return next as Boot })
  if (kept) { await start(kept); show('in'); void wear() }
  try {
    const next = await fresh
    if (kept?.me.id === next.me.id && boot) setBoot(next); else { await start(next); show('in') }
    await wear(); void syncNow()
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { if (kept && boot) { void syncNow(); return } await stop(); show('door'); void wear() } else if (!kept) show(e as Error)
  }
}
const wide = matchMedia('(min-width: 1000px)')
function Root() {
  useStore()
  const { parts, query } = useRoute(), [where, setWhere] = useState<Where>('wait'), [desk, setDesk] = useState(wide.matches), [away, setAway] = useState(false), isPublic = !APP && (parts[0] === 't' || parts[0] === 's') && !!parts[1]
  useEffect(() => {
    show = setWhere
    const size = () => setDesk(wide.matches), hide = () => setAway(document.hidden), online = () => void syncNow(), door = () => setWhere('door')
    wide.addEventListener('change', size); document.addEventListener('visibilitychange', hide); addEventListener('online', online); addEventListener('dorji:door', door)
    const beat = setInterval(() => { if (!document.hidden) void syncNow() }, 60000)
    if (!isPublic) void (async () => {
      await openApp((url) => void ownerBack(url).then((ok) => (ok ? open() : url.includes('problem') && toast(t('ঢোকা যায়নি। আবার চেষ্টা করুন।', 'That did not work. Try again.'), true)), (e) => toast(words(e), true)), () => { const d = document.querySelector<HTMLDialogElement>('dialog[open]:last-of-type'); if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); else if (canBack()) back(); else void leaveApp() }, (out) => { setAway(out); if (!out) void syncNow(); else void tomorrow() })
      await open(); await shown()
    })()
    return () => { wide.removeEventListener('change', size); document.removeEventListener('visibilitychange', hide); removeEventListener('online', online); removeEventListener('dorji:door', door); clearInterval(beat) }
  }, [])
  const look = shop().look, version = storeVersion()
  useEffect(() => { if (!isPublic && where === 'in') void wear() }, [JSON.stringify(look), version > 0, where])
  useEffect(() => { document.documentElement.classList.toggle('simple', !isPublic && (keep.get<boolean>('simple') ?? !!shop().simple)) }, [version, where])
  const page = isPublic ? parts[0] === 't' ? <TrackPage token={parts[1]} /> : <ShowroomPage slug={parts[1]} />
    : where === 'wait' ? <div style={{ paddingTop: '30dvh', display: 'grid', justifyItems: 'center' }}><Logo size={64} /><div style={{ width: '100%' }}><Loading /></div></div>
    : where instanceof Error ? <Trouble error={where} again={() => { setWhere('wait'); void open() }} />
    : where === 'door' || !boot ? <Door problem={query.has('problem') ? t('ঢোকা যায়নি। আবার চেষ্টা করুন।', 'That did not work. Try again.') : null} done={() => { setWhere('wait'); go('/', true); void open() }} />
    : <Guard away={away}>{!boot.place_ok && boot.running ? <Elsewhere /> : boot.me.role === 'karigar' ? <div className="public"><Karigar /></div> : desk ? <DeskShell /> : <PhoneShell />}</Guard>
  return <>{page}<Overlays /><ScanBox /></>
}
/** The package covers the phone or the computer, not this one. */
function Elsewhere() { const app = APP || !wide.matches; return <Empty icon={Hanger} title={app ? t('আপনার প্যাকেজ শুধু কম্পিউটারের জন্য', 'Your package is for the computer') : t('আপনার প্যাকেজ শুধু মোবাইল অ্যাপের জন্য', 'Your package is for the phone app')} text={app ? t(`কম্পিউটারে খুলুন: ${BASE.replace(/^https?:\/\//, '')}`, `Open ${BASE.replace(/^https?:\/\//, '')} on a computer`) : t('ফোনের অ্যাপে সব আছে। দুই জায়গায় চালাতে মোবাইল + ক্লাউড প্যাকেজ নিন।', 'Everything is in the phone app. Take Mobile + Cloud to use both.')}>{boot?.package && <button className="btn go" onClick={() => void openOutside(boot!.package!.url)}>{t('প্যাকেজ বদলান', 'Change the package')}</button>}<button className="btn" onClick={() => void leave()}>{t('বের হন', 'Sign out')}</button></Empty> }

/** The next mornings: how many to hand over and to try on. Works without internet, because the phone keeps the note itself. */
let told = ''
async function tomorrow() {
  if (!boot || !isDesk()) return
  const notes = [0, 1, 2, 3].map((n) => addDays(today(), n)).flatMap((day) => { const at = new Date(`${day}T09:00:00+06:00`), due = openOrders().filter((o) => o.due === day), trial = openOrders().filter((o) => o.trial === day && !allReady(o)), late = openOrders().filter((o) => o.due < day && !allReady(o)); return at.getTime() < Date.now() || !(due.length + trial.length + late.length) ? [] : [{ at, title: t('আজকের কাজ', 'Today’s work'), body: [due.length && t(`${num(due.length)}টি ডেলিভারি (${num(due.filter((o) => !allReady(o)).reduce((a, o) => a + itemsOf(o.id).length, 0))}টি পোশাক এখনো রেডি নয়)`, `${due.length} deliveries`), trial.length && t(`${num(trial.length)}টি ট্রায়াল`, `${trial.length} trials`), late.length && t(`${num(late.length)}টি দেরি`, `${late.length} late`)].filter(Boolean).join(', ') }] })
  const id = JSON.stringify(notes); if (id === told) return; told = id
  await remind(notes).catch(() => {})
}
document.title = t(brand.title, brand.title_en)
if (!document.getElementById('print')) document.body.append(Object.assign(document.createElement('div'), { id: 'print' }))
createRoot(document.getElementById('app')!).render(<StrictMode><Root /></StrictMode>)
if (!APP && 'serviceWorker' in navigator && !/\/(t|s)\//.test(location.pathname)) addEventListener('load', () => void navigator.serviceWorker.register(`${BASE}/sw.js`).then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage({ keep: [`${BASE}/`, ...performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\/(build|brand-fonts|brand|mark)\//.test(u) && u.startsWith(BASE))] })).catch(() => {}))
