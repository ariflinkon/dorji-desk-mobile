import type { ReactNode, SVGProps } from 'react'

/** Our own icons for the work of a tailor, drawn on the same grid and with the same line as the rest (Lucide): 24 by 24, a line of 2. */
type P = SVGProps<SVGSVGElement> & { size?: number }
const make = (d: ReactNode) => function Icon({ size = 22, ...rest }: P) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>{d}</svg> }
export const Shears = make(<><circle cx="5.5" cy="18" r="2.8" /><circle cx="14" cy="19" r="2.3" /><path d="M7.2 15.8 18 3c1.6 2.2 1.3 4.2-.2 6L9.6 17M13.2 16.8 6 4.5" /></>)
export const Spool = make(<><path d="M6 3h12M6 21h12M8 3v3h8V3M8 21v-3h8v3" /><path d="M7 6h10v12H7zM7 9.5l10-1.5M7 13l10-1.5M7 16.5 17 15" /></>)
export const Tape = make(<><path d="M12 5a7 5 0 1 0 0 10h9v5H11" /><path d="M5 10v5c0 2.8 2.7 5 6 5M19 10a7 5 0 0 0-7-5" /><circle cx="12" cy="10" r="1.8" /><path d="M14 15v2M17.5 15v2" /></>)
export const Hanger = make(<path d="M9.5 6.5a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.8v.5l9 6.2c1 .8.6 2.3-.8 2.3H3.8c-1.4 0-1.8-1.5-.8-2.3l9-6.2" />)
export const Machine = make(<><path d="M3 20h18M5 20v-3h14v3M17 17V8a3 3 0 0 0-3-3H5v5h7a2 2 0 0 1 2 2v5M7 10v4M7 5V3" /><circle cx="19.5" cy="9.5" r="1.5" /></>)
export const Iron = make(<><path d="M3 18h18v-3c0-4-3-6-7-6H9c-3.5 0-6 4-6 9z" /><path d="M9 9V7.5A2.5 2.5 0 0 1 11.5 5H18M8 14h8" /></>)
export const Needle = make(<><path d="M20 4 4 20M20 4c-2.5-.6-4.5.4-5.5 2l3.5 3.5c1.6-1 2.6-3 2-5.5z" /><path d="M17 7c-4-3-8-2-8 1s6 3 6 7-5 5-9 4" /></>)
export const Buttons = make(<><circle cx="12" cy="12" r="8.5" /><circle cx="9.8" cy="9.8" r=".9" /><circle cx="14.2" cy="9.8" r=".9" /><circle cx="9.8" cy="14.2" r=".9" /><circle cx="14.2" cy="14.2" r=".9" /></>)
export const Fitting = make(<><path d="M12 3v3M9 6h6l2.5 4L15 13l1 5H8l1-5-2.5-3zM12 18v3M8.5 21h7" /></>)
export const Bolt = make(<><path d="M4 7a3 3 0 0 1 3-3h10v13H7a3 3 0 0 0-3 3z" /><path d="M4 7v13h13a3 3 0 0 0 3-3V7M17 4a3 3 0 0 1 3 3M8 8h5M8 12h5" /></>)
export const Shop = make(<><path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM9 20v-5h6v5" /></>)

/** A small spool in the colour of the kind of garment. Beside it always stands a word. */
export function Thread({ group, size = 18 }: { group?: string; size?: number }) {
  const c = `var(--${['gents', 'ladies', 'kids', 'uniform'].includes(group ?? '') ? group : 'gents'})`
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v3H6zM6 18h12v3H6z" fill="#8a9a97" /><path d="M7.5 6h9v12h-9z" fill={c} /><path d="M7.5 9l9-1.2M7.5 12l9-1.2M7.5 15l9-1.2" stroke="#fff" strokeOpacity=".55" strokeWidth="1.1" /></svg>
}
/** The sign of the product: a needle whose thread runs into the letter দ. Shown until a super admin sets another. */
export function Sign({ size = 40, back = 'var(--main)' }: { size?: number; back?: string }) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true"><path d="M10 2h44a8 8 0 0 1 8 8v44a8 8 0 0 1-8 8H10a8 8 0 0 1-8-8V10a8 8 0 0 1 8-8z" fill={back} /><g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M13 18h38" stroke="#fff" strokeWidth="4.5" /><path d="M42 18v10c0 6-5 9-11 8-6-.9-8.5 4-5 7.5L38 53" stroke="#fff" strokeWidth="4.5" /><path d="M42 28c-7-9-20-8-22 1" stroke="var(--accent, #F5B700)" strokeWidth="3" strokeDasharray="5 4" /></g><circle cx="19" cy="33" r="3.2" fill="var(--accent, #F5B700)" /></svg>
}
