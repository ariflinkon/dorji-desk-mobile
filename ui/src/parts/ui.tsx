import { AlertTriangle, Camera, Check, ChevronLeft, CircleAlert, CircleCheck, ImagePlus, Mic, Play, Pause, Search, Square, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { words } from '../lib/api'
import { record, shrink, VOICE_SECONDS } from '../lib/media'
import { addFile, fileUrl } from '../lib/store'
import { digits, plain, t, toNumber } from '../lib/words'
import { Hanger } from './icons'

// ------------------------------------------------------------------ short words at the bottom, and one question at a time
type Toast = { id: number; text: string; bad?: boolean }
let say: (x: Toast | null) => void = () => {}
export function toast(text: string, bad = false) { say({ id: Date.now(), text, bad }) }
export const oops = (e: unknown) => toast(words(e), true)
type Question = { title: string; text?: ReactNode; yes: string; danger?: boolean; done: (ok: boolean) => void }
let put: (q: Question | null) => void = () => {}
/** Asks before something that cannot be taken back. */
export const sure = (title: string, yes: string, text?: ReactNode, danger = false) => new Promise<boolean>((done) => put({ title, yes, text, danger, done }))
export function Overlays() {
  const [x, setX] = useState<Toast | null>(null), [q, setQ] = useState<Question | null>(null)
  say = setX; put = setQ
  useEffect(() => { if (!x) return; const id = setTimeout(() => setX(null), x.bad ? 5500 : 2800); return () => clearTimeout(id) }, [x])
  const end = (ok: boolean) => { q?.done(ok); setQ(null) }
  return <>{q && <Ask title={q.title} close={() => end(false)} foot={<><button className="btn" onClick={() => end(false)}>{t('না, থাক', 'No')}</button><button className={`btn ${q.danger ? 'danger' : 'main'}`} onClick={() => end(true)}>{q.yes}</button></>}>{q.text ?? null}</Ask>}
    {x && <div className="toast" key={x.id} popover="manual" ref={(d) => { d?.showPopover?.() }} role={x.bad ? 'alert' : 'status'}>{x.bad ? <CircleAlert size={20} /> : <Check size={20} />}<span>{x.text}</span></div>}</>
}
export function Ask({ title, close, children, foot, broad }: { title: string; close: () => void; children?: ReactNode; foot?: ReactNode; broad?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} className={`ask${broad ? ' broad' : ''}`} aria-label={title} onCancel={(e) => { e.preventDefault(); close() }} onMouseDown={(e) => { if (e.target === ref.current) close() }}>
    <header><h2>{title}</h2><button className="icon-btn" onClick={close} aria-label={t('বন্ধ', 'Close')}><X /></button></header>{children != null && <div className="body stack">{children}</div>}{foot && <footer>{foot}</footer>}</dialog>
}

// ------------------------------------------------------------------ fields
export function Field({ label, children, help }: { label: ReactNode; children: ReactNode; help?: ReactNode }) { return <label className="field"><span>{label}</span>{children}{help && <small className="soft">{help}</small>}</label> }
type TextProps = { value: string; on: (v: string) => void; label: string; hint?: string; long?: boolean; type?: string; max?: number; bad?: boolean; auto?: boolean; help?: ReactNode; mode?: 'tel' | 'numeric' | 'text' | 'decimal' }
export function Text({ value, on, label, hint, long, type = 'text', max = 160, bad, auto, help, mode }: TextProps) {
  return <Field label={label} help={help}>{long ? <textarea className="in" value={value} maxLength={3000} placeholder={hint} onChange={(e) => on(e.target.value)} /> : <input className="in" type={type} inputMode={mode} value={value} maxLength={max} placeholder={hint} autoFocus={auto} aria-invalid={bad} onChange={(e) => on(e.target.value)} />}</Field>
}
/** A number, typed in Bangla or English digits. Empty is nothing, not zero. */
export function Num({ value, on, label, money, help, hide, auto, ...rest }: { value: number | null | undefined; on: (v: number | null) => void; label: string; money?: boolean; help?: ReactNode; hide?: boolean; auto?: boolean; placeholder?: string }) {
  const [text, setText] = useState(value == null ? '' : digits(value))
  useEffect(() => { setText((was) => (toNumber(was) === (value ?? null) ? was : value == null ? '' : digits(value))) }, [value])
  const type = (v: string) => { const p = plain(v).replace(/[^\d.-]/g, ''); setText(digits(p)); on(toNumber(p)) }
  const box = <input className="in num" inputMode="decimal" autoComplete="off" aria-label={hide ? label : undefined} autoFocus={auto} value={text} onChange={(e) => type(e.target.value)} onFocus={(e) => e.target.select()} {...rest} />
  const all = money ? <span className="in-money"><i>৳</i>{box}</span> : box
  return hide ? all : <Field label={label} help={help}>{all}</Field>
}
export function Day({ value, on, label, min, max, help }: { value: string | null | undefined; on: (v: string) => void; label: string; min?: string; max?: string; help?: ReactNode }) { return <Field label={label} help={help}><input className="in" type="date" value={value ?? ''} min={min} max={max} onChange={(e) => on(e.target.value)} /></Field> }
export function Pick<T extends string>({ value, on, of, label }: { value: T | null | undefined; on: (v: T) => void; of: [T, ReactNode][]; label?: string }) { return <fieldset>{label && <legend>{label}</legend>}<div className="pick">{of.map(([k, name]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => on(k)}>{name}</button>)}</div></fieldset> }
export function Many({ value, on, of, label }: { value: string[]; on: (v: string[]) => void; of: [string, ReactNode][]; label?: string }) { return <fieldset>{label && <legend>{label}</legend>}<div className="pick">{of.map(([k, name]) => <button key={k} type="button" aria-pressed={value.includes(k)} onClick={() => on(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])}>{value.includes(k) && <Check size={16} />}{name}</button>)}</div></fieldset> }
export function Select({ value, on, of, label, none }: { value: string | null | undefined; on: (v: string) => void; of: [string, string][]; label: string; none?: string }) { return <Field label={label}><select className="in" value={value ?? ''} onChange={(e) => on(e.target.value)}>{none !== undefined && <option value="">{none}</option>}{of.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field> }
export function Switch({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: ReactNode }) { return <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => set(!on)}><span className="grow">{children}</span><i /></button> }
export function Find({ value, on, hint, auto, id }: { value: string; on: (v: string) => void; hint: string; auto?: boolean; id?: string }) { return <div className="find"><Search size={20} /><input id={id} className="in" type="search" value={value} autoFocus={auto} placeholder={hint} aria-label={hint} onChange={(e) => on(e.target.value)} /></div> }
export function Tabs<T extends string>({ value, on, of }: { value: T; on: (v: T) => void; of: [T, ReactNode][] }) { return <div className="tabs" role="tablist">{of.map(([k, name]) => <button key={k} className="tab" role="tab" aria-selected={value === k} onClick={() => on(k)}>{name}</button>)}</div> }

// ------------------------------------------------------------------ what a page shows when it has nothing to show
export function Empty({ icon: Icon = Hanger, title, text, children }: { icon?: ComponentType<{ size?: number }>; title: string; text?: ReactNode; children?: ReactNode }) { return <div className="empty"><Icon size={52} /><h2>{title}</h2>{text && <p className="soft">{text}</p>}{children}</div> }
export function Loading({ text }: { text?: string }) { return <div role="status"><div className="wait" /><p className="center soft">{text ?? t('একটু অপেক্ষা করুন…', 'One moment…')}</p></div> }
export function Trouble({ error, again }: { error: unknown; again?: () => void }) { return <Empty icon={AlertTriangle} title={t('পাতাটি আনা গেল না', 'This page did not come')} text={words(error)}>{again && <button className="btn" onClick={again}>{t('আবার চেষ্টা', 'Try again')}</button>}</Empty> }
export function Note({ kind = '', children }: { kind?: '' | 'bad' | 'warn' | 'good'; children: ReactNode }) { return <div className={`note ${kind}`}>{kind === 'good' ? <CircleCheck size={20} /> : <CircleAlert size={20} />}<div className="grow">{children}</div></div> }
export function BackLink({ on, children }: { on: () => void; children: ReactNode }) { return <button className="btn bare" onClick={on}><ChevronLeft size={20} />{children}</button> }

// ------------------------------------------------------------------ pictures and voice
export function Pic({ id, alt = '' }: { id: string; alt?: string }) {
  const [url, setUrl] = useState<string | null | undefined>()
  useEffect(() => { let on = true; void fileUrl(id).then((u) => on && setUrl(u)); return () => { on = false } }, [id])
  return url ? <img src={url} alt={alt} /> : <span className="soft small center">{url === null ? t('ছবি এই ফোনে নেই', 'Not on this device') : ''}</span>
}
export function Shots({ ids, on, label, most = 12 }: { ids: string[] | undefined; on?: (ids: string[]) => void; label?: string; most?: number }) {
  const all = ids ?? [], [open, setOpen] = useState<string | null>(null), [busy, setBusy] = useState(false), camera = useRef<HTMLInputElement>(null), files = useRef<HTMLInputElement>(null)
  const take = async (list: FileList | null) => { if (!list?.length || !on) return; setBusy(true); try { const next = [...all]; for (const f of [...list].slice(0, most - all.length)) next.push(await addFile(await shrink(f))); on(next) } catch { toast(t('ছবিটি নেওয়া গেল না।', 'The picture could not be used.'), true) } setBusy(false) }
  if (!on && !all.length) return null
  return <div className="stack tight">{label && <span className="small strong">{label}</span>}<div className="shots">{all.map((id) => <div className="shot" key={id}><button onClick={() => setOpen(id)} aria-label={t('ছবি বড় করুন', 'Show the picture')} style={{ width: '100%', height: '100%' }}><Pic id={id} /></button>{on && <button className="x" onClick={() => on(all.filter((x) => x !== id))} aria-label={t('ছবি বাদ', 'Remove')}><X size={18} /></button>}</div>)}
    {on && all.length < most && <><button type="button" className="shot add" disabled={busy} onClick={() => camera.current?.click()}><Camera size={24} />{t('ছবি তুলুন', 'Camera')}</button><button type="button" className="shot add" disabled={busy} onClick={() => files.current?.click()}><ImagePlus size={24} />{t('গ্যালারি', 'Gallery')}</button>
      <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={(e) => { void take(e.target.files); e.target.value = '' }} /><input ref={files} hidden type="file" accept="image/*" multiple onChange={(e) => { void take(e.target.files); e.target.value = '' }} /></>}</div>
    {open && <Viewer id={open} close={() => setOpen(null)} />}</div>
}
export function Viewer({ id, close }: { id: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal(); return () => ref.current?.close() }, [])
  return <dialog ref={ref} className="viewer" style={{ width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none', border: 0 }} onCancel={close} onClick={close}><Pic id={id} /><button className="icon-btn" aria-label={t('বন্ধ', 'Close')}><X /></button></dialog>
}
const secs = (n: number) => digits(`${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`)
export function Voice({ id, length, on }: { id?: string | null; length?: number; on?: (id: string | null, secs: number) => void }) {
  const [at, setAt] = useState<number | null>(null), [playing, setPlaying] = useState(false), stop = useRef<(() => void) | null>(null), sound = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { stop.current?.(); sound.current?.pause() }, [])
  const start = async () => { try { setAt(0); const r = await record(setAt); stop.current = r.stop; const { blob, secs } = await r.done; stop.current = null; setAt(null); on?.(await addFile(blob), secs) } catch { setAt(null); toast(t('মাইক চালু করার অনুমতি দিন।', 'Please allow the microphone.'), true) } }
  const play = async () => { if (playing) { sound.current?.pause(); setPlaying(false); return } const url = await fileUrl(id!); if (!url) { toast(t('ভয়েস নোটটি এই ফোনে নেই। ইন্টারনেট এলে শোনা যাবে।', 'The voice note is not on this device yet.'), true); return } const a = (sound.current = new Audio(url)); a.onended = () => setPlaying(false); await a.play().then(() => setPlaying(true), () => toast(t('এই ফোনে চালানো গেল না।', 'It cannot be played here.'), true)) }
  if (at !== null) return <button type="button" className="btn danger" onClick={() => stop.current?.()}><Square size={18} />{t('থামান', 'Stop')} {secs(at)} / {secs(VOICE_SECONDS)}</button>
  if (id) return <div className="row tight"><button type="button" className="btn" onClick={() => void play()}>{playing ? <Pause size={18} /> : <Play size={18} />}{t('ভয়েস নোট', 'Voice note')} {length ? secs(length) : ''}</button>{on && <button type="button" className="icon-btn bad" onClick={() => on(null, 0)} aria-label={t('ভয়েস নোট বাদ', 'Remove')}><Trash2 size={20} /></button>}</div>
  return on ? <button type="button" className="btn" onClick={() => void start()}><Mic size={20} />{t('মুখে বলে রাখুন', 'Record a voice note')}</button> : null
}
/** A page that has to fetch from the server. */
export function useAsk<T>(get: () => Promise<T>, deps: unknown[] = []) {
  const [state, set] = useState<{ data?: T; error?: unknown }>({}), [n, again] = useState(0)
  useEffect(() => { let on = true; get().then((data) => on && set({ data }), (error) => on && set((s) => ({ ...s, error }))); return () => { on = false } }, [...deps, n])   // eslint-disable-line
  return { ...state, set: (data: T) => set({ data }), again: () => { set({}); again((x) => x + 1) } }
}
export const useName = () => useId()
