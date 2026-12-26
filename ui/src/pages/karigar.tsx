import { Check, LogOut, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { JOB, STAGE, WAGE } from '../lib/books'
import { workerSum } from '../lib/calc'
import { finish, mine, sync, syncNow, type Rec, useStore } from '../lib/store'
import { date, inches, near, num, taka, t, today } from '../lib/words'
import { Hanger, Thread } from '../parts/icons'
import { DrawPic } from '../parts/order'
import { Empty, Loading, Pick, Shots, sure, Tabs, toast, Voice } from '../parts/ui'
import { drawOf } from '../lib/shapes'
import { Figure } from './measure'
import { leave, syncWords } from './settings'

/** What a tailor sees: own work, measures, pictures and voice, and own money. Nothing else is ever sent to this phone. */
export function Karigar() {
  useStore()
  const [tab, setTab] = useState('work'), [open, setOpen] = useState<string | null>(null)
  if (!mine) return <Loading />
  if (!mine.worker) return <Empty title={t('আপনার নাম কারিগরের খাতার সাথে যুক্ত হয়নি', 'Your name is not linked to a tailor yet')} text={t('মালিককে বলুন সেটিংস > স্টাফ ও ফোন থেকে আপনার নামটি যুক্ত করতে।', 'Ask the owner to link it in Settings, Staff and phones.')}><button className="btn" onClick={() => void leave()}>{t('বের হন', 'Sign out')}</button></Empty>
  const mineJobs = (w: Rec) => (w.jobs ?? []) as Rec[], work = mine.work.filter((w) => mineJobs(w).some((j) => !j.done_at)).sort((a, b) => ((a.due ?? '9') < (b.due ?? '9') ? -1 : 1)), done = mine.work.filter((w) => mineJobs(w).every((j) => j.done_at)), s = workerSum(mine.worker, mine.wages), one = mine.work.find((w) => w.id === open)
  if (one) return <Piece w={one} back={() => setOpen(null)} />
  const rows = tab === 'done' ? done : work
  return <div className="stack"><h1>{mine.worker.name}</h1><Tabs value={tab} on={setTab} of={[['work', `${t('হাতের কাজ', 'Work')} ${num(work.length)}`], ['done', t('শেষ করা', 'Done')], ['money', t('পাওনা ও দাদন', 'Earnings')]]} />
    {tab === 'money' ? <><section className="paper"><p className="soft">{t('দোকানের কাছে পাওনা', 'The shop owes you')}</p><p className="big num">{taka(s.due)}</p><p>{t('দাদন বাকি', 'Advance to return')}: <b className="num">{taka(s.dadon)}</b></p></section><div className="list flush">{mine.wages.slice().reverse().map((w) => { const plus = ['piece', 'salary', 'overtime', 'bonus', 'fix'].includes(w.type); return <div className="line" key={w.id}><span className="grow"><b>{WAGE(w.type)}</b><span className="soft small" style={{ display: 'block' }}>{date(w.at)}{w.note && `, ${w.note}`}</span></span><b className={`num ${plus && w.amount >= 0 ? 'good' : ''}`}>{plus ? '+' : '−'}{taka(w.amount)}</b></div> })}</div>{!mine.wages.length && <p className="soft">{t('এখনো কোনো লেখা নেই।', 'Nothing yet.')}</p>}</>
      : rows.length ? <div className="stack" style={{ gap: 10 }}>{rows.map((w) => <button className="paper row between" key={w.id} onClick={() => setOpen(w.id)}><span className="grow"><b className="row tight"><Thread group={w.group} />{w.memo}: {w.name}{(w.qty ?? 1) > 1 && ` × ${num(w.qty)}`}</b><span className="soft small">{mineJobs(w).map((j) => JOB(j.job)).join(', ')}{w.for && `, ${w.for}`}</span></span><span className={`right small ${w.due && w.due < today() && tab !== 'done' ? 'bad' : ''}`}>{near(w.due)}</span></button>)}</div> : <Empty icon={Hanger} title={tab === 'done' ? t('গত এক মাসে শেষ করা কাজ নেই', 'Nothing finished lately') : t('এখন হাতে কোনো কাজ নেই', 'No work in hand')} />}
    <div className="row between small soft"><button className="btn low" onClick={() => void syncNow()}><RefreshCw size={16} />{syncWords()}</button><button className="btn low bare" onClick={() => void leave()}><LogOut size={16} />{t('বের হন', 'Sign out')}</button></div>{sync.problems[0] && <p className="bad small">{t(sync.problems[0].bn, sync.problems[0].en)}</p>}</div>
}
function Piece({ w, back }: { w: Rec; back: () => void }) {
  const [view, setView] = useState('draw'), fields = (w.fields ?? []) as { k: string; bn: string; en: string }[], values = (w.values ?? {}) as Record<string, number>, pictures = [...(w.photos ?? []), ...(w.order_photos ?? []), ...(w.designs ?? []).flatMap((d: Rec) => d.photos ?? [])], draws = [...(w.draws ?? []), ...(w.designs ?? []).map((d: Rec) => d.draw).filter(Boolean)] as string[]
  return <div className="stack"><button className="btn" style={{ justifySelf: 'start' }} onClick={back}>{t('সব কাজ', 'All work')}</button><section className="paper stack tight"><h1 className="row tight"><Thread group={w.group} size={24} />{w.memo}: {w.name}{(w.qty ?? 1) > 1 && ` × ${num(w.qty)}`}</h1><p>{w.for}{w.for && ', '}{t('ডেলিভারি', 'Delivery')} <b>{near(w.due)}</b>{w.trial && `, ${t('ট্রায়াল', 'trial')} ${near(w.trial)}`}</p><p className="soft">{t('এখন', 'Now')}: {STAGE(w.stage ?? 'new')}{w.shelf && `, ${t('তাক', 'shelf')} ${w.shelf}`}</p></section>
    {Object.keys(values).length > 0 && <><Pick value={view} on={setView} of={[['draw', t('ছবিতে মাপ', 'On the drawing')], ['list', t('তালিকা', 'List')]]} />{view === 'draw' && w.shape ? <Figure garment={{ id: '', kind: 'garment', shape: w.shape, fields, name: w.name }} values={values} /> : null}<div className="paper">{(view === 'list' || !w.shape) && Object.entries(values).map(([k, v]) => { const f = fields.find((x) => x.k === k); return <div className="row between" key={k} style={{ minHeight: 38 }}><span>{f ? t(f.bn, f.en ?? f.bn) : k}</span><b className="num">{inches(v)}</b></div> })}<p className="soft small">{w.unit === 'cm' ? t('সব মাপ সেন্টিমিটারে', 'In centimetres') : t('সব মাপ ইঞ্চিতে', 'In inches')}</p></div></>}
    {Object.keys(w.styles ?? {}).length > 0 && <div className="paper">{Object.values(w.styles as Record<string, string>).join(', ')}</div>}{(w.design_note || w.note) && <p className="paper pre">{[w.design_note, w.note].filter(Boolean).join('\n')}</p>}{w.voice && <Voice id={w.voice} />}{draws.length > 0 && <div className="draws">{draws.map((d) => <div className="draw" key={d}><DrawPic code={d} />{drawOf(d) && t(drawOf(d)!.bn, drawOf(d)!.en)}</div>)}</div>}<Shots ids={pictures} />
    <div className="foot">{(w.jobs as Rec[]).map((j) => j.done_at ? <p key={j.id} className="good row tight"><Check size={20} />{t(`${JOB(j.job)} শেষ, ${date(j.done_at)}`, `${JOB(j.job)} done, ${date(j.done_at)}`)}</p> : <button className="btn go" key={j.id} onClick={async () => { if (await sure(t(`${JOB(j.job)} শেষ হয়েছে?`, `Is the ${JOB(j.job).toLowerCase()} done?`), t('হ্যাঁ, শেষ', 'Yes'), t('জানালে মজুরি আপনার খাতায় উঠবে।', 'The wage is then written for you.'))) { finish(w.id, j.id); toast(t('দোকানে জানানো হয়েছে', 'The shop knows')) } }}><Check size={20} />{t(`${JOB(j.job)} শেষ`, `${JOB(j.job)} done`)}</button>)}</div></div>
}
