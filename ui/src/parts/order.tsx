import { AlertCircle, CalendarClock, CheckCircle2, ClipboardList, PackageCheck, Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import { allReady, customerName, GROUP, itemsOf, STAGE, stagesOn, sumOf } from '../lib/books'
import { isLate, STAGES, stageOf, stepsOf, type Stage } from '../lib/calc'
import { isDesk, type Rec } from '../lib/store'
import { drawOf } from '../lib/shapes'
import { near, num, taka, t } from '../lib/words'
import { Fitting, Iron, Machine, Needle, Shears, Tape, Thread } from './icons'

export const StageIcon = ({ stage, size = 18 }: { stage: Stage | string; size?: number }) => { const I = { new: ClipboardList, cut: Shears, sew: Machine, hand: Needle, iron: Iron, trial: Fitting, alter: Tape, ready: PackageCheck, done: Truck }[stage as Stage] ?? ClipboardList; return <I size={size} /> }
export function When({ order }: { order: Rec }) {
  if (order.status === 'cancelled') return <span className="mark soft">{t('বাতিল', 'Cancelled')}</span>
  if (order.status === 'delivered') return <span className="mark good"><CheckCircle2 size={16} />{t('নিয়ে গেছেন', 'Collected')}</span>
  if (order.status === 'quote') return <span className="mark soft"><ClipboardList size={16} />{t('কোটেশন', 'Quotation')}</span>
  if (isLate(order)) return <span className="mark bad"><AlertCircle size={16} />{near(order.due)}</span>
  return <span className={`mark ${allReady(order) ? 'good' : ''}`}>{allReady(order) ? <CheckCircle2 size={16} /> : <CalendarClock size={16} />}{near(order.due)}{allReady(order) ? `, ${t('রেডি', 'ready')}` : ''}</span>
}
export function Due({ sum }: { sum: { due: number; total: number } }) { return sum.due > 0 ? <span className="mark bad num">{t('বাকি', 'Due')} {taka(sum.due)}</span> : sum.due < 0 ? <span className="mark warn num">{t('ফেরত পাবেন', 'To return')} {taka(-sum.due)}</span> : <span className="mark good"><CheckCircle2 size={16} />{t('পরিশোধিত', 'Paid')}</span> }
/** What is in an order, in a few words: পাঞ্জাবি ২, শার্ট. */
export function pieces(items: Rec[]) { const all = new Map<string, number>(); for (const i of items) all.set(i.name, (all.get(i.name) ?? 0) + (i.qty ?? 1)); return [...all].map(([n, c]) => (c > 1 ? `${n} ${num(c)}` : n)).join(', ') }

/** An order looks like the tag that hangs on its cloth: a hole, a thread in the colour of the garment, the memo, the day and what is owed. */
export function OrderTag({ order, on, here }: { order: Rec; on: () => void; here?: boolean }) {
  const items = itemsOf(order.id), group = items[0]?.group
  return <button className="tag" onClick={on} aria-current={here}>
    <svg className="thread" width="24" height="34" viewBox="0 0 24 34" aria-hidden="true"><path d="M22 17C12 20 9 27 3 32M22 17C13 13 8 9 1 4" fill="none" stroke={`var(--${group ?? 'gents'})`} strokeWidth="2.2" strokeLinecap="round" /></svg>
    <span className="cloth"><span className="memo num">{order.memo}</span><span className="right"><When order={order} /></span>
      <span className="wrap">{customerName(order)}</span><span className="right">{isDesk() && <Due sum={sumOf(order)} />}</span>
      <span className="soft small row tight" style={{ gridColumn: '1 / -1' }}>{group && <Thread group={group} size={15} />}<span className="wrap">{group && `${GROUP(group)}: `}{pieces(items) || t('পোশাক নেই', 'No garments')}{order.type === 'alteration' ? ` (${t('মেরামত', 'alteration')})` : ''}</span></span></span></button>
}

/** The way a garment goes, as lines on a tape. With `on` each step can be tapped. */
export function TapeSteps({ item, on, steps, names }: { item: Rec; on?: (s: Stage) => void; steps?: string[]; names?: boolean }) {
  const all = stepsOf(item, steps ?? stagesOn()), at = STAGES.indexOf(stageOf(item))
  return <div className={`tape${on ? ' tall' : ''}`} role={on ? undefined : 'img'} aria-label={on ? undefined : `${t('এখন', 'Now')}: ${STAGE(stageOf(item))}`}><div className="strip">{all.map((s) => { const i = STAGES.indexOf(s), cls = `step${i < at || stageOf(item) === 'done' ? ' past' : i === at ? ' now' : ''}`; return on ? <button key={s} className={cls} onClick={() => on(s)} aria-label={STAGE(s)} aria-current={i === at ? 'step' : undefined} title={STAGE(s)}><StageIcon stage={s} /></button> : <span key={s} className={cls} /> })}</div>
    {names !== false && <span className="small row between"><span className="strong row tight"><StageIcon stage={stageOf(item)} size={16} />{STAGE(stageOf(item))}</span><span className="soft num">{num(all.findIndex((s) => s === stageOf(item)) + 1)} / {num(all.length)}</span></span>}</div>
}
export function DrawPic({ code }: { code: string }) { const x = drawOf(code); return x ? <svg viewBox="0 0 100 100" aria-hidden="true">{x.b && <path d={x.b} />}{x.s && <path className="s" d={x.s} />}<path className="k" d={x.k} strokeWidth="2.8" /></svg> : null }
export const Head = ({ title, children }: { title: ReactNode; children?: ReactNode }) => <div className="head"><h2>{title}</h2>{children}</div>
