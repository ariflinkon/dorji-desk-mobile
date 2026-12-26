import { ArrowLeft, ArrowRight, Check, History, Mic, TriangleAlert } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { garmentName, garments, lastMeasure, measuresOf } from '../lib/books'
import { convert, odd } from '../lib/calc'
import { back } from '../lib/route'
import { SHAPES, type Mark } from '../lib/shapes'
import { canListen, listen, measuresIn } from '../lib/speech'
import { add, get, shop, type Rec, useStore } from '../lib/store'
import { digits, date, daysTo, dayOf, inches, nowIso, plain, t, toNumber } from '../lib/words'
import { Ladies } from '../parts/lock'
import { Thread } from '../parts/icons'
import { Ask, Empty, Note, Pick, Shots, Text, toast } from '../parts/ui'

export type Taken = { values: Record<string, number>; styles: Record<string, string>; unit: 'inch' | 'cm'; note: string; photos: string[] }
export const emptyTaken = (): Taken => ({ values: {}, styles: {}, unit: shop().unit === 'cm' ? 'cm' : 'inch', note: '', photos: [] })
export const takenOf = (m?: Rec): Taken => (m ? { values: { ...m.values }, styles: { ...m.styles }, unit: m.unit ?? 'inch', note: m.note ?? '', photos: m.photos ?? [] } : emptyTaken())
type F = { k: string; bn: string; en: string; min: number; max: number }
export const fieldsOf = (g?: Rec): F[] => g?.fields ?? []
/** What the numbers are compared with, in the unit of now. */
export const lastIn = (m: Rec | undefined, unit: string) => Object.fromEntries(Object.entries((m?.values ?? {}) as Record<string, number>).map(([k, v]) => [k, convert(v, m?.unit ?? 'inch', unit)]))

/** The garment as a line drawing. A tap on a place opens its measure. */
export function Figure({ garment, values, on, open, bad }: { garment: Rec; values: Record<string, number | undefined>; on?: (k: string) => void; open?: string | null; bad?: Set<string> }) {
  const fields = fieldsOf(garment), low = fields.some((f) => f.k.startsWith('p_')), [part, setPart] = useState<'top' | 'low'>('top')
  const now = low && open ? (open.startsWith('p_') ? 'low' : SHAPES[garment.shape]?.marks[open] ? 'top' : part) : part
  const s = now === 'low' ? SHAPES.trouser : SHAPES[garment.shape]
  if (!s) return null
  const label = (f: F) => { const v = values[f.k]; return v != null ? inches(v) : t(f.bn, f.en).split(/ \(|\//)[0].trim() }
  const has = fields.filter((f) => s.marks[f.k]).sort((a, b) => +(a.k === open) - +(b.k === open))
  return <div className="figure">{low && <Pick value={now} on={(p) => { setPart(p); const first = fields.find((f) => f.k.startsWith('p_') === (p === 'low')); if (first && on) on(first.k) }} of={[['top', t('ওপরের অংশ', 'Upper part')], ['low', t('পায়জামা / প্যান্ট', 'Trousers')]]} />}
    <svg viewBox="0 0 360 424" role="group" aria-label={garmentName(garment)}><path className="body cloth-line" d={s.body} />{s.lines && <path className="cloth-line" strokeWidth="1.6" style={{ strokeWidth: 1.5 }} d={s.lines} />}{s.stitch && <path className="stitch" d={s.stitch} />}
      {has.map((f) => { const [x1, y1, x2, y2] = s.marks[f.k].line; return <g key={f.k} className={`m${open === f.k ? ' on' : ''}`}><line className="t0" x1={x1} y1={y1} x2={x2} y2={y2} /></g> })}
      {has.map((f) => { const { line: [x1, y1, x2, y2], at: [x, y] }: Mark = s.marks[f.k], text = label(f), v = values[f.k] != null, w = v ? 54 : Math.max(44, [...text].length * 8 + 12), cls = `m${v ? ' has' : ''}${open === f.k ? ' on' : ''}${bad?.has(f.k) ? ' odd' : ''}`
        return <g key={f.k} className={cls} role={on ? 'button' : undefined} tabIndex={on ? 0 : undefined} aria-label={`${t(f.bn, f.en)} ${v ? text : ''}`} onClick={() => on?.(f.k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on?.(f.k) } }}><line className="hit" x1={x1} y1={y1} x2={x2} y2={y2} /><rect x={Math.min(358 - w, Math.max(2, x - w / 2))} y={y - 14} width={w} height={28} rx={4} /><text x={Math.min(358 - w, Math.max(2, x - w / 2)) + w / 2} y={y + 1.5} fontSize={v ? 18 : 13.5}>{text}</text></g> })}</svg></div>
}

/** Drawing, keys and list together. The same numbers stand in all three. */
export function MeasureForm({ garment, value, on, last }: { garment: Rec; value: Taken; on: (v: Taken) => void; last?: Rec }) {
  const fields = fieldsOf(garment), [open, setOpen] = useState<string | null>(fields[0]?.k ?? null), box = useRef<HTMLInputElement>(null), [ear, setEar] = useState(false)
  const before = useMemo(() => lastIn(last, value.unit), [last, value.unit])
  const at = fields.findIndex((f) => f.k === open), f = fields[at]
  const issue = (x: F) => (value.values[x.k] == null ? null : odd(x, value.values[x.k], value.unit, before[x.k]))
  const bad = new Set(fields.filter(issue).map((x) => x.k))
  const set = (k: string, v: number | null) => { const values = { ...value.values }; if (v == null) delete values[k]; else values[k] = v; on({ ...value, values }) }
  const step = (n: number) => { const next = fields[at + n]; if (next) { setOpen(next.k); requestAnimationFrame(() => box.current?.focus({ preventScroll: true })) } }
  const tap = (k: string) => { setOpen(k); requestAnimationFrame(() => { box.current?.focus({ preventScroll: true }); box.current?.select() }) }
  const say = async () => { setEar(true); const text = await listen(); setEar(false); if (!text) { toast(t('শোনা যায়নি। আবার বলুন।', 'Not heard. Say it again.'), true); return } const got = measuresIn(text, fields, open), n = Object.keys(got).length; if (!n) { toast(t(`“${text}” থেকে মাপ বোঝা যায়নি। যেমন বলুন: বুক আটত্রিশ।`, `No measure in “${text}”.`), true); return } on({ ...value, values: { ...value.values, ...got } }); toast(Object.entries(got).map(([k, v]) => { const x = fields.find((y) => y.k === k)!; return `${t(x.bn, x.en)} ${inches(v)}` }).join(', ')) }
  const part = (n: number) => { if (!f) return; const v = Math.trunc(value.values[f.k] ?? 0); set(f.k, v + n) }
  // What is being typed stays as it is, so that the point in 32.5 is not lost on the way.
  const [draft, setDraft] = useState<{ k: string; text: string } | null>(null)
  const v = f ? value.values[f.k] : undefined, why = f && issue(f)
  return <div className="stack">
    <div className="fit"><Figure garment={garment} values={value.values} on={tap} open={open} bad={bad} />
      <div className="stack">
        {f && <div className="pad"><div className="row between"><div className="grow"><h3>{t(f.bn, f.en)}</h3>{before[f.k] != null && <span className="soft small num">{t('আগের মাপ', 'Last time')} {inches(before[f.k])}</span>}</div><div className="row tight"><button type="button" className="icon-btn" disabled={at <= 0} onClick={() => step(-1)} aria-label={t('আগের ঘর', 'Previous')}><ArrowLeft /></button><button type="button" className="icon-btn" disabled={at >= fields.length - 1} onClick={() => step(1)} aria-label={t('পরের ঘর', 'Next')}><ArrowRight /></button></div></div>
          <div className="row tight"><input ref={box} className="in grow" inputMode="decimal" autoComplete="off" aria-label={t(f.bn, f.en)} value={draft?.k === f.k && toNumber(draft.text) === (v ?? null) ? digits(draft.text) : v == null ? '' : inches(v)} placeholder="—" onChange={(e) => { const raw = plain(e.target.value).replace('¼', '.25').replace('½', '.5').replace('¾', '.75'); setDraft({ k: f.k, text: raw.replace(/[^\d.]/g, '') }); if (raw === '') set(f.k, null); else { const n = toNumber(raw.replace(/[^\d.]/g, '')); if (n != null && n < 400) set(f.k, n) } }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); step(1) } }} />
            {value.unit === 'inch' && ([[0.25, '¼'], [0.5, '½'], [0.75, '¾']] as const).map(([n, name]) => <button type="button" key={n} className="part" aria-pressed={v != null && v % 1 === n} onClick={() => part(v != null && v % 1 === n ? 0 : n)}>{name}</button>)}</div>
          {why && <p className="bad small row tight"><TriangleAlert size={17} />{why === 'range' ? t('মাপটা অস্বাভাবিক লাগছে, ফিতা আবার ধরুন।', 'This looks unusual. Please measure again.') : t(`আগের মাপের চেয়ে অনেক আলাদা (${inches(before[f.k])})।`, `Very different from last time (${inches(before[f.k])}).`)}</p>}
          <div className="row tight between"><span className="soft small">{value.unit === 'inch' ? t('ইঞ্চিতে', 'In inches') : t('সেন্টিমিটারে', 'In centimetres')}</span>{canListen() && <button type="button" className="btn low" disabled={ear} onClick={() => void say()}><Mic size={18} />{ear ? t('শুনছি…', 'Listening…') : t('মুখে বলুন', 'Say it')}</button>}</div></div>}
        <div className="paper"><div className="head"><h3>{t('সব মাপ', 'All measures')}</h3><Pick value={value.unit} on={(u) => on({ ...value, unit: u, values: Object.fromEntries(Object.entries(value.values).map(([k, x]) => [k, convert(x, value.unit, u)])) })} of={[['inch', t('ইঞ্চি', 'Inch')], ['cm', t('সেমি', 'cm')]]} /></div>
          <div className="sizes">{fields.map((x) => <label key={x.k}><span>{t(x.bn, x.en)}{before[x.k] != null && <small className="soft num"> ({inches(before[x.k])})</small>}</span><ListBox v={value.values[x.k]} set={(n) => set(x.k, n)} focus={() => setOpen(x.k)} />{bad.has(x.k) ? <TriangleAlert size={20} className="bad" aria-label={t('অস্বাভাবিক', 'Unusual')} /> : value.values[x.k] != null ? <Check size={20} className="good" aria-hidden /> : <span />}</label>)}</div></div>
      </div></div>
    {(garment.styles ?? []).map((s: Rec) => <Pick key={s.k} label={t(s.bn, s.en ?? s.bn)} value={value.styles[s.k]} on={(o) => on({ ...value, styles: { ...value.styles, [s.k]: value.styles[s.k] === o ? '' : o } })} of={(s.of ?? []).map((o: string) => [o, o] as [string, string])} />)}
    <Text label={t('মাপের নোট', 'Note')} value={value.note} on={(note) => on({ ...value, note })} long hint={t('যেমন: ডান কাঁধ একটু নিচু', 'For example: right shoulder a little lower')} />
  </div>
}
function ListBox({ v, set, focus }: { v?: number; set: (n: number | null) => void; focus: () => void }) {
  const [text, setText] = useState<string | null>(null)
  return <input className="in num" inputMode="decimal" autoComplete="off" value={text ?? (v == null ? '' : inches(v))} onFocus={() => { focus(); setText(v == null ? '' : String(v)) }} onBlur={() => setText(null)} onChange={(e) => { const raw = plain(e.target.value).replace(/[^\d.]/g, ''); setText(raw); set(toNumber(raw)) }} />
}

/** Old measures get a word: a body changes in a year, a child sooner. */
export function OldNote({ m, person }: { m?: Rec; person?: Rec }) {
  if (!m?.at) return null
  const months = Math.floor(-daysTo(dayOf(m.at)) / 30), most = /ছেলে|মেয়ে|বাচ্চা|son|daughter|child/i.test(person?.relation ?? '') ? 6 : (shop().measure_months ?? 12)
  return months >= most ? <Note kind="warn">{t(`এই মাপ ${inches(months)} মাস আগের। নতুন করে মেপে নিলে ভালো।`, `These measures are ${months} months old. Better to measure again.`)}</Note> : null
}
export function MeasurePage({ person, garment }: { person: string; garment?: string }) {
  useStore()
  const p = get('person', person), all = garments().filter((g) => !g.off), [gid, setGid] = useState(garment || ''), g = get('garment', gid)
  if (!p) return <Empty title={t('এই মানুষটির তথ্য নেই', 'This person was not found')} />
  if (!g) return <div className="stack page slim-page"><h2>{p.name}: {t('কোন পোশাকের মাপ?', 'Which garment?')}</h2><div className="list flush">{all.map((x) => <button key={x.id} className="line" onClick={() => setGid(x.id)}><Thread group={x.group} /><span className="grow">{garmentName(x)}</span>{lastMeasure(p.id, x.id) && <span className="soft small">{date(lastMeasure(p.id, x.id)!.at)}</span>}</button>)}</div></div>
  return <Ladies when={g.group === 'ladies'}><OneMeasure key={g.id} p={p} g={g} /></Ladies>
}
function OneMeasure({ p, g }: { p: Rec; g: Rec }) {
  const last = lastMeasure(p.id, g.id), [v, setV] = useState(() => takenOf(last)), [old, setOld] = useState(false)
  const save = () => { if (!Object.keys(v.values).length) { toast(t('অন্তত একটি মাপ লিখুন।', 'Write at least one measure.'), true); return } add('measure', { person_id: p.id, customer_id: p.customer_id, garment_id: g.id, ...v, note: v.note || undefined, photos: v.photos.length ? v.photos : undefined, at: nowIso() }); toast(t('মাপ সেভ হয়েছে', 'Measures saved')); back(`/customers/${p.customer_id}`) }
  return <div className="stack page"><div className="head"><div><h2>{p.name}</h2><span className="row tight soft"><Thread group={g.group} />{garmentName(g)}</span></div>{last && <button className="btn low" onClick={() => setOld(true)}><History size={18} />{t('আগের সব মাপ', 'History')}</button>}</div><OldNote m={last} person={p} /><MeasureForm garment={g} value={v} on={setV} last={last} /><Shots label={t('ছবি', 'Pictures')} ids={v.photos} on={(photos) => setV({ ...v, photos })} most={6} /><div className="foot"><button className="btn go" onClick={save}><Check />{t('মাপ সেভ করুন', 'Save measures')}</button></div>
    {old && <Compare person={p} garment={g} close={() => setOld(false)} />}</div>
}
/** Every time this person was measured for the garment, beside each other. */
export function Compare({ person, garment, close }: { person: Rec; garment: Rec; close: () => void }) {
  const all = measuresOf(person.customer_id).filter((m) => m.person_id === person.id && m.garment_id === garment.id).slice(0, 6), unit = all[0]?.unit ?? 'inch', rows = all.map((m) => lastIn(m, unit))
  return <Ask broad title={`${person.name}: ${garmentName(garment)}`} close={close}><div className="scroll-x"><table className="t"><thead><tr><th>{t('মাপ', 'Measure')}</th>{all.map((m) => <th key={m.id} className="right">{date(m.at, true)}</th>)}</tr></thead><tbody>{fieldsOf(garment).filter((f) => rows.some((r) => r[f.k] != null)).map((f) => <tr key={f.k}><td>{t(f.bn, f.en)}</td>{rows.map((r, i) => { const older = rows[i + 1]?.[f.k], d = r[f.k] != null && older != null ? r[f.k] - older : 0; return <td key={i} className="right num">{r[f.k] == null ? '—' : inches(r[f.k])}{d !== 0 && <small className={d > 0 ? 'warn' : 'good'}> {d > 0 ? '+' : '−'}{inches(Math.abs(d))}</small>}</td> })}</tr>)}</tbody></table></div>{all.length < 2 && <p className="soft">{t('তুলনা করতে অন্তত দুইবারের মাপ লাগবে।', 'Two sets of measures are needed to compare.')}</p>}</Ask>
}
