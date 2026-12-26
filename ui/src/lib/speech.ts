import { APP } from './env'
import { plain } from './words'

/** Measures said aloud. The phone itself listens; nothing is paid for and nothing goes through our server. */
const WORDS = 'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই একশো'.split(' ')
const flat = (s: string) => s.normalize('NFC').replace(/য়/g, 'য়').replace(/ড়/g, 'ড়').replace(/ঁ/g, '').replace(/ঊ/g, 'উ').replace(/ী/g, 'ি').replace(/ু|ূ/g, 'ু')
const NUMBER = new Map(WORDS.map((w, i) => [flat(w), i]))
for (const [w, i] of Object.entries({ আঠার: 18, এগার: 11, বার: 12, তের: 13, পনের: 15, ষোল: 16, সতের: 17, কুড়ি: 20, তিরিশ: 30, ছয়: 6, নয়: 9, একশ: 100 })) NUMBER.set(flat(w), i)
/** Half past thirty-eight: সাড়ে আটত্রিশ is 38.5, সোয়া a quarter more, পৌনে a quarter less. */
export function heard(text: string): number | null {
  const parts = plain(text.replace(/[,।]/g, ' ')).split(/\s+/).filter(Boolean)
  let add = 0, value: number | null = null
  for (const w of parts) {
    const f = flat(w)
    if (f === flat('সাড়ে')) add = 0.5; else if (f === flat('সোয়া')) add = 0.25; else if (f === flat('পৌনে')) add = -0.25
    else if (f === flat('দেড়')) value = 1.5; else if (f === flat('আড়াই')) value = 2.5
    else if (f === flat('আধা') && value !== null) value += 0.5
    else if (f === flat('পোয়া') && value !== null) value += 0.25
    else if (/^\d+(\.\d+)?$/.test(w)) value = parseFloat(w)
    else if (/^\d+\/\d+$/.test(w) && value !== null) { const [a, b] = w.split('/').map(Number); if (b) value += a / b }
    else if (NUMBER.has(f)) value = NUMBER.get(f)!
  }
  return value === null ? null : value + add
}
/** "বুক আটত্রিশ লম্বা সাড়ে আটাশ" fills two places; a number alone fills the one that is open. */
export function measuresIn(text: string, fields: { k: string; bn: string; en: string }[], open: string | null): Record<string, number> {
  const names = fields.flatMap((f) => [...f.bn.split(/[/()]/), f.en].map((n) => ({ k: f.k, n: flat(n.trim().toLowerCase()) }))).filter((x) => x.n.length > 1).sort((a, b) => b.n.length - a.n.length)
  let rest = flat(text.toLowerCase()); const at: { k: string; from: number; to: number }[] = []
  for (const { k, n } of names) { const i = rest.indexOf(n); if (i >= 0 && !at.some((x) => x.k === k)) { at.push({ k, from: i, to: i + n.length }); rest = rest.slice(0, i) + '\u0001'.repeat(n.length) + rest.slice(i + n.length) } }
  at.sort((a, b) => a.from - b.from)
  const found: Record<string, number> = {}
  at.forEach((x, i) => { const v = heard(rest.slice(x.to, at[i + 1]?.from).replaceAll('\u0001', ' ')); if (v !== null) found[x.k] = v })
  if (!at.length && open) { const v = heard(text); if (v !== null) found[open] = v }
  return found
}

type Ear = { lang: string; interimResults: boolean; maxAlternatives: number; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onerror: () => void; onend: () => void; start(): void; stop(): void }
const Web = () => { const w = window as unknown as Record<string, new () => Ear>; return w.SpeechRecognition ?? w.webkitSpeechRecognition }
export const canListen = () => APP || !!Web()
export async function listen(): Promise<string | null> {
  if (APP) {
    const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
    if (!(await SpeechRecognition.available()).available) return null
    if ((await SpeechRecognition.requestPermissions()).speechRecognition !== 'granted') return null
    const got = await SpeechRecognition.start({ language: 'bn-BD', maxResults: 1, popup: true, partialResults: false }).catch(() => null)
    return got?.matches?.[0] ?? null
  }
  const Kind = Web(); if (!Kind) return null
  return new Promise((done) => { const ear = new Kind(); ear.lang = 'bn-BD'; ear.interimResults = false; ear.maxAlternatives = 1; ear.onresult = (e) => done(e.results[0][0].transcript); ear.onerror = () => done(null); ear.onend = () => done(null); ear.start() })
}
