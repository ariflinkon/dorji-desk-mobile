import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { dayLoads } from '../lib/books'
import { pressure } from '../lib/calc'
import { shop } from '../lib/store'
import { addDays, date, digits, dow, monthName, num, t, today, weekday } from '../lib/words'

export const PRESSURE = (p: 'free' | 'busy' | 'full') => ({ free: t('ফাঁকা', 'Free'), busy: t('চাপ আছে', 'Busy'), full: t('ভর্তি', 'Full') })[p]
/** A month in which every day says how full it is, in words and in colour. */
export function LoadCalendar({ value, on, more = 0, past = false }: { value?: string | null; on: (day: string) => void; more?: number; past?: boolean }) {
  const [month, setMonth] = useState((value ?? today()).slice(0, 7)), first = `${month}-01`, days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate(), loads = dayLoads(), s = shop()
  const move = (n: number) => { const d = new Date(`${first}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)) }
  return <div className="stack tight"><div className="row between"><button type="button" className="icon-btn" onClick={() => move(-1)} aria-label={t('আগের মাস', 'Previous month')}><ChevronLeft /></button><h3>{monthName(month)}</h3><button type="button" className="icon-btn" onClick={() => move(1)} aria-label={t('পরের মাস', 'Next month')}><ChevronRight /></button></div>
    <div className="cal">{[0, 1, 2, 3, 4, 5, 6].map((d) => <span key={d}>{weekday(d)}</span>)}{Array.from({ length: dow(first) }, (_, i) => <i key={i} />)}
      {Array.from({ length: days }, (_, i) => { const day = addDays(first, i), load = loads.get(day), off = (s.off_days ?? []).includes(dow(day)), p = pressure(load, s, value === day ? 0 : more), gone = day < today()
        return <button type="button" key={day} disabled={gone && !past} className={`${gone ? 'past ' : ''}${off && !load ? 'none' : gone ? '' : p}${day === today() ? ' today' : ''}`} aria-pressed={value === day} aria-label={`${date(day)}, ${off ? t('ছুটি', 'Closed') : PRESSURE(p)}, ${num(load?.orders)} ${t('অর্ডার', 'orders')}`} onClick={() => on(day)}><b>{digits(i + 1)}</b><small>{off && !load ? t('ছুটি', 'Off') : load ? num(load.orders) + t('টি', '') : ' '}</small></button> })}</div>
    <div className="row flow small" style={{ gap: 14 }}>{(['free', 'busy', 'full'] as const).map((p) => <span key={p} className="row tight"><i className={`cal-key ${p}`} style={{ width: 14, height: 14, background: { free: '#cfe8d5', busy: '#ffe58a', full: '#f3b6b6' }[p] }} />{PRESSURE(p)}</span>)}<span className="soft">{t('সংখ্যা মানে অর্ডার', 'Numbers are orders')}</span></div></div>
}
