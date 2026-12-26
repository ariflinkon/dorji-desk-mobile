import { FileText, Image as Pic, Printer, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { APP, keep } from '../lib/env'
import { give, printers, share } from '../lib/native'
import { joined, pdf, png, print, thermal, webBluetooth } from '../lib/paper'
import type { Size } from '../lib/papers'
import { t } from '../lib/words'
import { Ask, Loading, Pick, toast } from './ui'

export type Printer = { address: string | null; name: string; size: '2' | '3' }
/** Shows a paper before it leaves, and sends it: printer, roll, PDF, picture or any app of the phone. */
export function Give({ title, file, make, close, roll = true }: { title: string; file: string; make: (size: Size) => Promise<HTMLCanvasElement[]>; close: () => void; roll?: boolean }) {
  const kept = keep.get<Printer>('printer'), [size, setSize] = useState<Size>(roll && keep.get<Size>('paper') || 'a'), [pages, setPages] = useState<HTMLCanvasElement[] | null>(null), [url, setUrl] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; setPages(null); void make(size).then(async (p) => { if (!on) return; setPages(p); setUrl(URL.createObjectURL(await png(joined(p)))) }, () => on && toast(t('কাগজটি বানানো গেল না।', 'The paper could not be made.'), true)); keep.set('paper', size); return () => { on = false } }, [size])
  const run = (what: () => Promise<unknown>) => async () => { setBusy(true); try { await what() } catch { toast(t('হলো না। প্রিন্টার বা অ্যাপ চালু আছে কি না দেখুন।', 'That did not work. Check the printer or the app.'), true) } setBusy(false) }
  const mm = size === 'a' ? 210 : size === '2' ? 48 : 72
  return <Ask title={title} close={close} foot={<><button className="btn" disabled={!pages || busy} onClick={run(async () => give(await pdf(pages!, mm), `${file}.pdf`))}><FileText size={19} />PDF</button><button className="btn" disabled={!pages || busy} onClick={run(async () => give(await png(joined(pages!)), `${file}.png`))}><Pic size={19} />{t('ছবি', 'Picture')}</button><button className="btn main" disabled={!pages || busy} onClick={run(async () => share(await png(joined(pages!)), `${file}.png`))}><Share2 size={19} />{t('শেয়ার', 'Share')}</button></>}>
    {roll && <Pick value={size} on={setSize} of={[['a', t('সাধারণ কাগজ', 'Sheet')], ['2', t('২ ইঞ্চি রোল', '2 inch roll')], ['3', t('৩ ইঞ্চি রোল', '3 inch roll')]]} />}
    <button className="btn go wide" disabled={!pages || busy} onClick={run(async () => { if (size === 'a') return print(pages!, file); if (APP && !kept?.address) { toast(t('আগে সেটিংস থেকে প্রিন্টার বাছুন।', 'Choose a printer in Settings first.'), true); return } if (!APP && !webBluetooth()) return print(pages!, file); await thermal(joined(pages!), kept?.address ?? null); toast(t('প্রিন্টারে পাঠানো হয়েছে', 'Sent to the printer')) })}><Printer size={20} />{t('প্রিন্ট', 'Print')}{size !== 'a' && kept?.name ? `: ${kept.name}` : ''}</button>
    {pages && url ? <img src={url} alt={title} style={{ width: '100%', border: '1px solid var(--line)' }} /> : <Loading />}</Ask>
}
export function PrinterPick() {
  const [all, setAll] = useState<{ name: string; address: string }[] | null>(null), [kept, setKept] = useState(keep.get<Printer>('printer'))
  const put = (p: Printer | null) => { keep.set('printer', p); setKept(p) }
  if (!APP) return <p className="soft">{webBluetooth() ? t('মেমো প্রিন্টের সময় ব্লুটুথ প্রিন্টার বাছার তালিকা আসবে।', 'A list of Bluetooth printers opens when you print a memo.') : t('এই ব্রাউজার ব্লুটুথ প্রিন্টার চেনে না। কম্পিউটারের সাথে লাগানো প্রিন্টারে প্রিন্ট হবে, অথবা মোবাইল অ্যাপ ব্যবহার করুন।', 'This browser cannot reach Bluetooth printers. Use a printer of the computer, or the phone app.')}</p>
  return <div className="stack">{kept && <p>{t('বাছা আছে', 'Chosen')}: <b>{kept.name}</b></p>}<button className="btn" onClick={() => void printers().then(setAll, () => toast(t('ব্লুটুথ চালু করে অনুমতি দিন।', 'Turn on Bluetooth and allow it.'), true))}><Printer size={20} />{t('ফোনের সাথে জোড়া প্রিন্টার দেখুন', 'Show paired printers')}</button>
    {all?.length === 0 && <p className="soft">{t('কোনো প্রিন্টার জোড়া নেই। আগে ফোনের ব্লুটুথ সেটিংসে গিয়ে প্রিন্টারটি জোড়া দিন।', 'No printer is paired. Pair it in the Bluetooth settings of the phone first.')}</p>}{all?.map((p) => <button key={p.address} className="btn" onClick={() => { put({ ...p, size: '2' }); setAll(null) }}>{p.name}</button>)}</div>
}
