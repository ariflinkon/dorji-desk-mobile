import { Delete, Fingerprint, Lock } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { brand, keep, pinHash, token } from '../lib/env'
import { finger, hasFinger } from '../lib/native'
import { bump, shop } from '../lib/store'
import { digits, t } from '../lib/words'
import { Sign } from './icons'

/** Numbers to tap. `check` says whether the PIN was right. */
export function PinPad({ title, check, foot, length = 4 }: { title: string; check: (pin: string) => Promise<string | null | true>; foot?: ReactNode; length?: number }) {
  const [pin, setPin] = useState(''), [wrong, setWrong] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const run = async (p: string) => { setBusy(true); const a = await check(p); if (a !== true) { setPin(''); setWrong(a ?? t('পিন মেলেনি', 'Wrong PIN')) } setBusy(false) }
  const add = (n: string) => { if (busy || pin.length >= 6) return; const next = pin + n; setPin(next); setWrong(null); if (length === 4 && next.length === 4) void run(next) }
  useEffect(() => { const key = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) add(e.key); else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1)); else if (e.key === 'Enter' && pin.length >= 4) void run(pin) }; addEventListener('keydown', key); return () => removeEventListener('keydown', key) })
  return <div className="stack" style={{ width: 'min(300px, 80vw)', justifySelf: 'center' }}><h2 className="center">{title}</h2><div className="dots" aria-label={digits(pin.length)}>{Array.from({ length: Math.max(length, pin.length) }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div><p className="center bad small" role="alert" style={{ minHeight: '1.6em' }}>{wrong}</p>
    <div className="pins">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} type="button" onClick={() => add(String(n))}>{digits(n)}</button>)}<span>{length !== 4 && pin.length >= 4 && <button type="button" className="btn main wide" style={{ height: '100%' }} disabled={busy} onClick={() => void run(pin)}>{t('ঢুকুন', 'Enter')}</button>}</span><button type="button" onClick={() => add('0')}>{digits(0)}</button><button type="button" onClick={() => setPin((p) => p.slice(0, -1))} aria-label={t('মুছুন', 'Delete')}><Delete /></button></div>{foot}</div>
}

// ------------------------------------------------------------------ measures and pictures of women have a lock of their own
export async function newPin(pin: string) { const salt = token(16); return { salt, hash: await pinHash(pin, salt) } }
export const samePin = async (pin: string, kept: { salt: string; hash: string }) => (await pinHash(pin, kept.salt)) === kept.hash
let openUntil = 0
export const ladiesOpen = () => !shop().ladies_pin || Date.now() < openUntil
export const ladiesClose = () => { openUntil = 0 }
/** Shows what is inside only after the PIN, and closes again after ten minutes or when the app is left. */
export function Ladies({ when, children }: { when: boolean; children: ReactNode }) {
  const [, again] = useState(0)
  useEffect(() => { if (!when || !shop().ladies_pin) return; const id = setInterval(() => again((x) => x + 1), 20000); return () => clearInterval(id) }, [when])
  if (!when || ladiesOpen()) return <>{children}</>
  return <div className="paper"><PinPad title={t('লেডিস মাপের পিন', 'PIN for ladies’ measures')} check={async (p) => { if (!(await samePin(p, shop().ladies_pin))) return null; openUntil = Date.now() + 10 * 60000; bump(); return true }} /></div>
}

// ------------------------------------------------------------------ the lock of the app on this phone
export type AppLock = { salt: string; hash: string; finger: boolean }
export function Guard({ children, away }: { children: ReactNode; away: boolean }) {
  const kept = keep.get<AppLock>('lock'), [open, setOpen] = useState(!kept), [can, setCan] = useState(false)
  useEffect(() => { if (!away) return; ladiesClose(); const id = setTimeout(() => keep.get('lock') && setOpen(false), 60000); return () => clearTimeout(id) }, [away])
  const touch = async () => { if (await finger(t('দোকান খুলতে আঙুল দিন', 'Open the shop'))) setOpen(true) }
  useEffect(() => { if (open || !kept?.finger) return; void hasFinger().then((ok) => { setCan(ok); if (ok) void touch() }) }, [open])
  if (open) return <>{children}</>
  return <div className="lock"><div style={{ justifySelf: 'center' }}><Sign size={56} /></div><PinPad title={brand.name} check={async (p) => { if (!kept || (await samePin(p, kept))) { setOpen(true); return true } return null }} foot={can && <button className="btn wide" onClick={() => void touch()}><Fingerprint />{t('আঙুলের ছাপ', 'Fingerprint')}</button>} /></div>
}
export const LockIcon = Lock
