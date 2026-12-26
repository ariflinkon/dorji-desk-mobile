import { ChevronLeft, LogIn, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ask, setKey, words } from '../lib/api'
import { APP, BASE, brand, keep, setBrand, token, type Brand } from '../lib/env'
import { closeOutside, openOutside } from '../lib/native'
import { bump } from '../lib/store'
import { ROLE } from '../lib/books'
import { lang, setLang, t } from '../lib/words'
import { Logo } from '../parts/logo'
import { PinPad } from '../parts/lock'
import { Note, Text } from '../parts/ui'

export const TYPES = (): [string, string][] => [['gents', t('জেন্টস টেইলার্স', 'Gents')], ['ladies', t('লেডিস টেইলার্স', 'Ladies')], ['both', t('জেন্টস ও লেডিস', 'Both')], ['boutique', t('বুটিক', 'Boutique')]]
type Known = { name: string; shop: string; people: { id: number; name: string; role: string }[] }

/** The app signs in through the browser of the phone. The secret never leaves this phone, so a code alone opens nothing. */
export async function ownerIn() {
  if (!APP) { location.href = `${BASE}/login`; return }
  const secret = token(64); keep.set('secret', secret)
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  await openOutside(`${BASE}/login?app=${btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`)
}
/** Back from the browser: net.geckox.dorji://in?code=… Says true when somebody came in. */
export async function ownerBack(url: string): Promise<boolean> {
  const code = /[?&]code=([A-Za-z0-9]{48})/.exec(url)?.[1], secret = keep.get<string>('secret')
  void closeOutside()
  if (!code || !secret) return false
  const a = await ask<{ key: string }>('enter', { body: { code, secret } })
  keep.set('secret', null); await setKey('login', a.key)
  return true
}

export function Door({ done, problem }: { done: () => void; problem?: string | null }) {
  const [device, setDevice] = useState<Known | null>(null), [who, setWho] = useState<number | null>(null), [join, setJoin] = useState(false), [code, setCode] = useState(''), [wrong, setWrong] = useState(problem ?? ''), [busy, setBusy] = useState(false)
  useEffect(() => { ask<{ brand: Brand; device: Known | null }>('door').then((a) => { setBrand(a.brand); setDevice(a.device); bump() }, () => {}) }, [])
  const letIn = async () => { setBusy(true); setWrong(''); try { const a = await ask<{ device: Known; key?: string }>('join', { body: { code } }); if (a.key) await setKey('device', a.key); setDevice(a.device); setJoin(false) } catch (e) { setWrong(words(e)) } setBusy(false) }
  const person = device?.people.find((p) => p.id === who)
  return <div className="door"><div className="cloth"><Rail /><div className="name row"><Logo size={60} back="rgb(255 255 255 / 0.14)" /><div><h1 style={{ fontSize: 'var(--f-xxl)' }}>{t(brand.title, brand.title_en)}</h1><p>{t('মাপ, অর্ডার, কারিগর আর টাকার খাতা, সব এক জায়গায়।', 'Measures, orders, tailors and money in one book.')}</p></div></div></div>
    <div className="in-here">{wrong && <Note kind="bad">{wrong}</Note>}
      {person ? <><button className="btn bare" style={{ justifySelf: 'start' }} onClick={() => setWho(null)}><ChevronLeft size={20} />{t('অন্য কেউ', 'Somebody else')}</button><PinPad title={person.name} length={6} check={async (pin) => { try { const a = await ask<{ key?: string }>('pin', { body: { member_id: person.id, pin } }); if (a.key) await setKey('login', a.key); done(); return true } catch (e) { return words(e) } }} /></>
        : join ? <><h2>{t('মালিকের দেওয়া কোড লিখুন', 'Type the code from the owner')}</h2><p className="soft">{t('মালিকের ফোনে: আরও > সেটিংস > স্টাফ ও ফোন > ফোন যুক্ত করুন।', 'On the owner’s phone: More, Settings, Staff and phones, Let a phone in.')}</p><Text label={t('কোড', 'Code')} value={code} on={(c) => setCode(c.toUpperCase())} auto max={20} /><button className="btn go" disabled={busy || code.trim().length < 6} onClick={() => void letIn()}>{t('ফোন যুক্ত করুন', 'Let this phone in')}</button><button className="btn bare" onClick={() => setJoin(false)}>{t('ফিরে যান', 'Back')}</button></>
          : <>{device && device.people.length > 0 && <><h2>{device.shop}</h2><div className="list">{device.people.map((p) => <button className="line" key={p.id} onClick={() => setWho(p.id)}><b className="grow">{p.name}</b><span className="soft small">{ROLE(p.role)}</span></button>)}</div></>}
            <button className={`btn ${device ? '' : 'go'}`} onClick={() => ownerIn().catch((e) => setWrong(words(e)))}><LogIn size={20} />{t('দোকানের মালিক হিসেবে ঢুকুন', 'Come in as the owner')}</button><p className="soft small">{t('Google, Facebook বা ইমেইল দিয়ে। নতুন হলে ফ্রি ট্রায়াল এখান থেকেই শুরু হবে।', 'With Google, Facebook or e-mail. New here? The free trial starts the same way.')}</p>{!device && <button className="btn" onClick={() => setJoin(true)}><Smartphone size={20} />{t('আমি স্টাফ বা কারিগর', 'I am staff')}</button>}<button className="btn bare" onClick={() => { const l = lang === 'bn' ? 'en' : 'bn'; keep.set('own-lang', l); setLang(l); bump() }}>{lang === 'bn' ? 'English' : 'বাংলা'}</button></>}</div></div>
}
/** A rail with finished clothes, drawn by hand for the door. */
function Rail() {
  return <svg className="hang" viewBox="0 0 400 260" preserveAspectRatio="xMidYMin slice" aria-hidden="true" fill="none" strokeLinejoin="round" strokeLinecap="round"><path d="M-10 26H410" stroke="#fff" strokeWidth="4" opacity=".55" />
    {([[70, 'M48 58 70 48l22 10 20 26-14 10-6-8v58H48V86l-6 8-14-10z', '#2f5da8', 'M70 50v94M62 50l8 10 8-10'], [160, 'M142 56l18-8 18 8 14 34-12 6-5-10 13 78h-56l13-78-5 10-12-6z', '#7a2e68', 'M150 52q10 16 20 0M136 150h48'], [250, 'M234 54l16-6 16 6 16 30-11 7-5-7v62h-32V84l-5 7-11-7z', '#d9701a', 'M250 48v44M243 60h14'], [340, 'M318 58l22-10 22 10 18 28-13 9-6-8v66h-42V87l-6 8-13-9z', '#6e9b2d', 'M340 52v98M326 104h10M344 104h10']] as [number, string, string, string][]).map(([x, d, c, s]) => <g key={x}><path d={`M${x} 26q6 6 0 12l0 10`} stroke="#fff" strokeWidth="2" /><path d={d} fill={c} stroke="#fff" strokeWidth="2" /><path d={s} stroke="#fff" strokeWidth="1.2" strokeDasharray="4 3" /></g>)}</svg>
}
