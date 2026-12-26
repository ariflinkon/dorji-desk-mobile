import { useRef } from 'react'
import { addFile } from '../lib/store'
import { t } from '../lib/words'

/** A signature with a finger. */
export function Sign({ on }: { on: (id: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), down = useRef(false)
  const at = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 720, ((e.clientY - b.top) / b.height) * 300] as const }
  const begin = (e: React.PointerEvent) => { const c = ref.current!, g = c.getContext('2d')!; c.setPointerCapture(e.pointerId); if (!down.current && !c.dataset.used) { g.fillStyle = '#fff'; g.fillRect(0, 0, 720, 300) } c.dataset.used = '1'; down.current = true; g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#14262B'; g.beginPath(); g.moveTo(...at(e)) }
  const end = () => { if (!down.current) return; down.current = false; ref.current!.toBlob((b) => { if (b) void addFile(b).then(on) }, 'image/jpeg', 0.8) }
  return <div className="stack tight"><span className="small strong">{t('স্বাক্ষর', 'Signature')}</span><canvas ref={ref} width={720} height={300} className="sign" onPointerDown={begin} onPointerMove={(e) => { if (down.current) { const g = ref.current!.getContext('2d')!; g.lineTo(...at(e)); g.stroke() } }} onPointerUp={end} onPointerCancel={end} /><button className="btn low" onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, 720, 300); delete c.dataset.used; on(null) }}>{t('মুছে আবার', 'Clear')}</button></div>
}
