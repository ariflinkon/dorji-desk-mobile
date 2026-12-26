import { itemsOf, stagesOn } from './books'
import { nextStage, STAGES, stageOf, type Stage } from './calc'
import { boot, change, get, type Rec } from './store'
import { nowIso } from './words'

/** Puts a garment on another step. The jobs of the steps it has passed count as finished, and the server writes their wages down. */
export function move(item: Rec, stage: Stage): Rec {
  if (stageOf(item) === stage) return item
  const at = nowIso(), to = STAGES.indexOf(stage)
  const jobs = (item.jobs ?? []).map((j: Rec) => (!j.done_at && STAGES.indexOf(j.job) < to ? { ...j, done_at: at } : j))
  const next = change(item, { stage, log: [...(item.log ?? []), { s: stage, at, by: boot!.me.name }], ...(item.jobs ? { jobs } : {}), ...(stage === 'done' ? { delivered: item.qty ?? 1 } : {}) })
  settle(item.order_id)
  return next
}
export const forward = (item: Rec) => { const n = nextStage(item, stagesOn()); return n ? move(item, n) : item }
/** The order is over when every garment has left, and open again when one comes back. */
export function settle(orderId: string) {
  const order = get('order', orderId), all = itemsOf(orderId); if (!order || !all.length || order.status === 'cancelled' || order.status === 'quote') return
  const over = all.every((i) => stageOf(i) === 'done')
  if (over && order.status !== 'delivered') change(order, { status: 'delivered', delivered_at: nowIso() })
  if (!over && order.status === 'delivered') change(order, { status: 'open', delivered_at: null })
}
/** What a tailor gets for a piece: an own rate if there is one, or the usual one of the garment. Who has a salary gets nothing for the piece. */
export function rateOf(worker: Rec | undefined, garment: Rec | undefined, job: string): number { if (worker?.pay === 'month') return 0; return worker?.rates?.[`${garment?.id}:${job}`] ?? garment?.wages?.[job] ?? 0 }
export const JOBS = ['cut', 'sew', 'hand', 'iron', 'alter']
