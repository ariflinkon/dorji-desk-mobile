import jsQR from 'jsqr'
import { ScanLine } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { customerName, itemsOf, STAGE, stagesOn } from '../lib/books'
import { nextStage, stageOf } from '../lib/calc'
import { go } from '../lib/route'
import { get, list, useStore } from '../lib/store'
import { forward, move } from '../lib/work'
import { t } from '../lib/words'
import { StageIcon, TapeSteps } from '../parts/order'
import { Ask, Empty, Find, toast } from '../parts/ui'

/** The camera, until it sees a QR code. */
export function Camera({ on }: { on: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), [no, setNo] = useState(false), told = useRef('')
  useEffect(() => {
    let stream: MediaStream | null = null, live = true, id = 0; const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!
    const look = () => { if (!live) return; const v = video.current; if (v && v.readyState >= 2 && v.videoWidth) { const by = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * by; c.height = v.videoHeight * by; g.drawImage(v, 0, 0, c.width, c.height); const got = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); if (got?.data && got.data !== told.current) { told.current = got.data; setTimeout(() => { told.current = '' }, 2500); on(got.data) } } id = window.setTimeout(look, 160) }
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => { if (!live) { s.getTracks().forEach((x) => x.stop()); return } stream = s; video.current!.srcObject = s; void video.current!.play(); look() }, () => setNo(true)) ?? setNo(true)
    return () => { live = false; clearTimeout(id); stream?.getTracks().forEach((x) => x.stop()) }
  }, [])
  return no ? <Empty icon={ScanLine} title={t('ক্যামেরা চালু হয়নি', 'The camera is off')} text={t('ফোনের সেটিংস থেকে ক্যামেরার অনুমতি দিন, অথবা নিচে মেমো নম্বর লিখুন।', 'Allow the camera in the settings of the phone.')} /> : <div className="scan"><video ref={video} playsInline muted /></div>
}
let open: ((done: (text: string | null) => void) => void) | null = null
/** One scan, asked for from anywhere. */
export const scanOnce = () => new Promise<string | null>((done) => (open ? open(done) : done(null)))
export function ScanBox() { const [done, setDone] = useState<((x: string | null) => void) | null>(null); open = (d) => setDone(() => d); const end = (x: string | null) => { done?.(x); setDone(null) }; return done ? <Ask title={t('QR স্ক্যান', 'Scan')} close={() => end(null)}><Camera on={end} /></Ask> : null }

/** Scan the tag of a garment and it goes one step on; scan a memo and the order opens. */
export function Scan() {
  useStore()
  const [id, setId] = useState<string | null>(null), [q, setQ] = useState(''), i = get('item', id), o = get('order', i?.order_id), next = i && nextStage(i, stagesOn())
  const seen = (text: string) => { const item = /^dorji:item:([0-9a-f-]{36})$/.exec(text)?.[1], tok = /\/t\/([A-Za-z0-9]{20,40})/.exec(text)?.[1]; if (item && get('item', item)) { navigator.vibrate?.(60); setId(item) } else if (tok) { const x = list('order').find((y) => y.token === tok); if (x) go(`/orders/${x.id}`); else toast(t('এই মেমো এই দোকানের নয়।', 'This memo is not of this shop.'), true) } else toast(t('এটি এই দোকানের QR নয়।', 'This QR is not ours.'), true) }
  const found = q ? list('order').filter((x) => String(x.memo).toLowerCase().includes(q.toLowerCase())).slice(0, 6) : []
  return <div className="stack page slim-page">{!i && <><Camera on={seen} /><p className="center soft">{t('পোশাকের QR ট্যাগ বা মেমোর QR ক্যামেরার সামনে ধরুন।', 'Hold the tag or the memo before the camera.')}</p><Find value={q} on={setQ} hint={t('অথবা মেমো নম্বর লিখুন', 'Or type the memo number')} />{found.map((x) => <button className="btn" key={x.id} onClick={() => go(`/orders/${x.id}`)}>{x.memo}, {customerName(x)}</button>)}</>}
    {i && o && <div className="paper stack"><h2>{o.memo}: {i.name}</h2><p className="soft">{customerName(o)}, {itemsOf(o.id).length > 1 ? t('একাধিক পোশাকের অর্ডার', 'Several garments') : ''}</p><TapeSteps item={i} on={(s) => s !== 'done' && move(i, s)} />{next && next !== 'done' && <button className="btn go" onClick={() => { const x = forward(i); toast(`${i.name}: ${STAGE(stageOf(x))}`); setId(null) }}><StageIcon stage={next} />{t(`${STAGE(next)} ধাপে নিন`, `Move to ${STAGE(next)}`)}</button>}<div className="two"><button className="btn" onClick={() => go(`/orders/${o.id}`)}>{t('অর্ডার খুলুন', 'Open the order')}</button><button className="btn" onClick={() => setId(null)}>{t('আরেকটি স্ক্যান', 'Scan another')}</button></div></div>}</div>
}
