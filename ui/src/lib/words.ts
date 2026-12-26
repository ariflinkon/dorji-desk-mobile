import { keep } from './env'

/** Bangla and English side by side: t('অর্ডার', 'Order'). */
export type Lang = 'bn' | 'en'
export let lang: Lang = keep.get<Lang>('lang') ?? 'bn'
export function setLang(next: Lang) { lang = next; keep.set('lang', next); if (typeof document !== 'undefined') document.documentElement.lang = next }
export const t = (bn: string, en: string) => (lang === 'bn' ? bn : en)

const DIGITS = '০১২৩৪৫৬৭৮৯'
export const bn = (text: string | number) => String(text).replace(/\d/g, (d) => DIGITS[+d])
export const digits = (text: string | number) => (lang === 'bn' ? bn(text) : String(text))
/** Numbers typed in either script. */
export const plain = (text: string) => text.replace(/[০-৯]/g, (d) => String(DIGITS.indexOf(d))).replace(/,/g, '')
export function toNumber(text: string): number | null { const s = plain(text).trim(); if (s === '' || !/^-?\d*\.?\d*$/.test(s)) return null; const n = parseFloat(s); return Number.isFinite(n) ? n : null }

function group(n: number) { const [a, b] = String(Math.round(Math.abs(n) * 100) / 100).split('.'); const tail = a.slice(-3); const head = a.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ','); return (n < 0 ? '−' : '') + (head ? `${head},` : '') + tail + (b ? `.${b.padEnd(2, '0')}` : '') }
export const num = (n: number | null | undefined) => digits(group(n ?? 0).replace(/(\.\d)0$/, '$1'))
export const taka = (n: number | null | undefined) => { const v = Math.round((n ?? 0) * 100) / 100; return (v < 0 ? '−' : '') + '৳' + digits(group(Math.abs(v))) }

const MONTHS: Record<Lang, string[]> = { bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] }
const WEEK: Record<Lang, string[]> = { bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
export const weekday = (n: number) => WEEK[lang][n]
export const monthName = (key: string) => { const [y, m] = key.split('-'); return `${MONTHS[lang][+m - 1]} ${digits(y)}` }

/** Days are plain text, 2026-12-26, in the time of Bangladesh. */
export const dayOf = (at: string | number | Date) => (typeof at === 'string' && at.length === 10 ? at : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date(at)))
export const today = () => dayOf(Date.now())
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
export const daysTo = (day: string, from = today()) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5)
export const dow = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()
export function date(at?: string | null, year = false) { if (!at) return '—'; const [y, m, d] = dayOf(at).split('-'); return `${digits(+d)} ${MONTHS[lang][+m - 1]}${year || y !== today().slice(0, 4) ? ` ${digits(y)}` : ''}` }
export function clock(at: string) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at)).split(':'), hour = +h % 24, time = digits(`${hour % 12 || 12}:${m}`)
  return lang === 'en' ? `${time} ${hour < 12 ? 'am' : 'pm'}` : `${hour < 4 ? 'রাত' : hour < 6 ? 'ভোর' : hour < 12 ? 'সকাল' : hour < 15 ? 'দুপুর' : hour < 18 ? 'বিকেল' : hour < 20 ? 'সন্ধ্যা' : 'রাত'} ${time}`
}
/** Today, tomorrow, 3 days late… */
export function near(day?: string | null) {
  if (!day) return t('তারিখ নেই', 'No date')
  const n = daysTo(day)
  return n === 0 ? t('আজ', 'Today') : n === 1 ? t('আগামীকাল', 'Tomorrow') : n < 0 ? t(`${bn(-n)} দিন দেরি`, `${-n} days late`) : `${date(day)}, ${weekday(dow(day))}`
}
export const nowIso = () => new Date().toISOString()
/** A chosen day at this hour of the clock, for entries that are written down later. */
export const atDay = (day: string) => (day === today() ? nowIso() : `${day}T12:00:00+06:00`)

const FRACTION: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' }
/** 38.5 is 38½ on a tape. */
export function inches(v: number | null | undefined) { if (v == null) return '—'; const whole = Math.trunc(v), rest = FRACTION[String(Math.round((v - whole) * 100) / 100)]; return rest ? `${whole ? digits(whole) : ''}${rest}` : digits(Math.round(v * 100) / 100) }

export const phoneOk = (p: string) => /^01[3-9]\d{8}$/.test(cleanPhone(p))
export const cleanPhone = (p: string) => plain(p).replace(/[^\d]/g, '').replace(/^(00)?88(?=01)/, '')
