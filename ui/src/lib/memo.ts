import { boot, list } from './store'
import { keep } from './env'

/** Memo numbers are counted on each device apart, with its own letter in front, so two phones without internet never write the same one. */
export function nextMemo(): string {
  const letter = boot?.prefix ?? 'A', kept = keep.get<Record<string, number>>('memo') ?? {}, spot = `${boot?.shop.id}:${letter}`
  const seen = list('order').reduce((a, o) => { const m = new RegExp(`^${letter}-(\\d+)$`).exec(String(o.memo)); return m ? Math.max(a, +m[1]) : a }, 1000)
  const n = Math.max(seen, kept[spot] ?? 0) + 1
  keep.set('memo', { ...kept, [spot]: n })
  return `${letter}-${n}`
}
