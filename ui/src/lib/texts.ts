import { customerDue, remindersOf, sumOf } from './books'
import { BASE } from './env'
import { openOutside } from './native'
import { add, get, shop, type Rec } from './store'
import { cleanPhone, date, nowIso, num, t } from './words'

/** The messages a shop sends from its own WhatsApp or SMS. The first three are also on the server, in App\Services\Messenger::TEXTS. */
export const EVENTS = ['confirm', 'trial', 'ready', 'due', 'unclaimed', 'offer'] as const
export type Event = (typeof EVENTS)[number]
export const EVENT = (e: Event): string => ({ confirm: t('অর্ডার কনফার্ম', 'Order confirmed'), trial: t('ট্রায়াল রেডি', 'Trial ready'), ready: t('ডেলিভারি রেডি', 'Ready to collect'), due: t('বাকির তাগাদা', 'Money owed'), unclaimed: t('না নেওয়া পোশাক', 'Not collected'), offer: t('ঈদ অফার', 'Eid offer') })[e]
export const TEXTS: Record<Event, string> = {
  confirm: '{name}, আপনার অর্ডার নেওয়া হয়েছে।\nমেমো: {memo}\nডেলিভারি: {date}\nমোট ৳{total}, বাকি ৳{due}\nঅবস্থা দেখুন: {link}\n{shop}',
  trial: '{name}, আপনার পোশাক ট্রায়ালের জন্য রেডি। মেমো: {memo}\nসময় করে এসে দেখে যান।\n{shop}',
  ready: '{name}, আপনার পোশাক রেডি। মেমো: {memo}\nবাকি ৳{due}\nঅবস্থা দেখুন: {link}\n{shop}',
  due: '{name}, আপনার কাছে ৳{due} বাকি আছে। সুবিধামতো দিয়ে দিলে উপকার হয়।\n{shop}',
  unclaimed: '{name}, আপনার পোশাক অনেক দিন ধরে রেডি আছে। মেমো: {memo}\nদয়া করে নিয়ে যান।\n{shop}',
  offer: '{name}, ঈদের অর্ডার নেওয়া শুরু হয়েছে। আগে দিলে আগে পাবেন।\n{shop}',
}
export const trackLink = (o: Rec) => `${BASE}/t/${o.token}`
export function message(event: Event, customer: Rec | undefined, order?: Rec): string {
  const s = shop(), sum = order ? sumOf(order) : null, due = event === 'due' && customer ? customerDue(customer) : sum?.due ?? 0
  const words: Record<string, string> = { name: customer?.name ?? '', memo: order?.memo ?? '', date: order?.due ? date(order.due) : '', total: num(sum?.total), due: num(Math.max(0, due)), link: order?.token ? trackLink(order) : '', shop: s.name ?? '' }
  return String(s.texts?.[event] ?? TEXTS[event]).replace(/\{(\w+)\}/g, (all, k) => words[k] ?? all)
}
export function send(channel: 'whatsapp' | 'sms', event: Event, customer: Rec, order?: Rec) {
  const text = message(event, customer, order), phone = `88${cleanPhone(customer.phone ?? '')}`
  add('reminder', { order_id: order?.id, customer_id: customer.id, event, channel, at: nowIso() })
  void openOutside(channel === 'whatsapp' ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : `sms:+${phone}?body=${encodeURIComponent(text)}`)
}
export const call = (phone: string) => { location.href = `tel:${cleanPhone(phone)}` }
export const lastReminder = (o: Rec) => { const all = remindersOf(o.id); return all.length ? { count: all.length, at: all.map((r) => r.at).sort().at(-1) as string } : null }
export const customerOf = (o: Rec) => get('customer', o.customer_id)
