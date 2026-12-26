import { useState } from 'react'
import { BASE, brand } from '../lib/env'
import { Sign } from './icons'

/** The icon a super admin chose, or the sign of the product. Without internet the sign stands in for it. */
export function Logo({ size = 40, back }: { size?: number; back?: string }) {
  const src = brand.pictures.icon ?? null, [bad, setBad] = useState<string | null>(null)
  return src && bad !== src ? <img src={src} width={size} height={size} alt="" style={{ objectFit: 'contain', borderRadius: 6 }} onError={() => setBad(src)} /> : <Sign size={size} back={back} />
}
export const publicFile = (id: string) => `${BASE}/api/p/file/${id}`
