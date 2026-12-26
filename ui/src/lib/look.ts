import FONTS from '../../../resources/fonts.json'
import { BASE, brand, keep } from './env'
import { bump, shop } from './store'
import { openDB } from 'idb'

/**
 * Letters and colours. The list of fonts is one file, shared with the server: resources/fonts.json. The two usual ones are inside the app
 * (design/fonts.css); another is fetched from our own server when somebody chooses it, and stays on the device from then on.
 */
export type FontKey = keyof typeof FONTS
type Font = { name: string; weights: number[]; head_only?: boolean }
export const fonts = FONTS as Record<string, Font>
export const BUILT_IN = ['google-sans', 'baloo-da-2']
export const SIZES = { small: 0.9, normal: 1, big: 1.16 } as const
export type LookChoice = { text?: string | null; head?: string | null; size?: keyof typeof SIZES | null }

const BENGALI = 'U+0020,U+00A0,U+0951-0952,U+0964-0965,U+0980-09FE,U+200B-200D,U+20B9,U+25CC', LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+2000-200A,U+2010-206F,U+20AC,U+2122,U+2212'
const safe = (key: string | null | undefined, usual: string, head: boolean) => (key && fonts[key] && (head || !fonts[key].head_only) ? key : usual)
export const family = (key: string) => `"${fonts[key].name}"`
const there = new Set<string>(BUILT_IN)
const box = () => openDB('dorji-fonts', 1, { upgrade(d) { d.createObjectStore('files') } })

/** True when the letters are there, from the device or from the server. */
export async function fetchFont(key: string): Promise<boolean> {
  if (there.has(key)) return true
  try {
    const db = await box(), faces: FontFace[] = []
    for (const weight of fonts[key].weights) for (const part of ['bengali', 'latin']) {
      const file = `${key}-${part}-${weight}.woff2`
      let data = (await db.get('files', file)) as ArrayBuffer | undefined
      if (!data) { const a = await fetch(`${BASE}/brand-fonts/${file}`); if (!a.ok) throw new Error(file); data = await a.arrayBuffer(); await db.put('files', data, file) }
      faces.push(new FontFace(fonts[key].name, data, { weight: String(weight), unicodeRange: part === 'bengali' ? BENGALI : LATIN }))
    }
    for (const f of await Promise.all(faces.map((f) => f.load()))) document.fonts.add(f)
    there.add(key)
    return true
  } catch { return false }
}

/** What counts now: the choice of this person on this device, of the shop, of the product. */
export function look(): { text: string; head: string; size: keyof typeof SIZES; own: boolean } {
  const s = (shop().look ?? {}) as LookChoice, mine = keep.get<LookChoice>('look') ?? {}
  const text = mine.text ?? s.text, head = mine.head ?? s.head, size = mine.size ?? s.size
  return { text: safe(text, safe(brand.fonts.text, 'google-sans', false), false), head: safe(head, safe(brand.fonts.head, 'baloo-da-2', true), true), size: size && SIZES[size] ? size : 'normal', own: !!(text || head || size) }
}
let shown = ''
/** Puts the look on the page. Letters that are not on the device yet and cannot come leave the former ones where they are. */
export async function wear(choice = look(), colours = brand.colours) {
  const css = document.documentElement.style
  css.setProperty('--main', colours.main); css.setProperty('--deep', colours.deep); css.setProperty('--accent', colours.accent)
  css.setProperty('--scale', String(SIZES[choice.size]))
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', colours.main)
  const id = `${choice.text}|${choice.head}`
  if (id === shown) return true
  const got = await Promise.all([fetchFont(choice.text), fetchFont(choice.head)])
  if (got[0]) css.setProperty('--text', `${family(choice.text)}, "Google Sans"`)
  if (got[1]) css.setProperty('--head', `${family(choice.head)}, "Baloo Da 2"`)
  if (got[0] && got[1]) { if (shown) bump(); shown = id }
  return got[0] && got[1]
}
/** The families for a drawing on a canvas, such as a memo. */
export const paperFonts = () => { const l = look(); return { text: there.has(l.text) ? `${family(l.text)}, "Google Sans"` : '"Google Sans"', head: there.has(l.head) ? `${family(l.head)}, "Baloo Da 2"` : '"Baloo Da 2"' } }
export async function ready() { await Promise.all(['400 16px', '500 16px', '600 16px'].map((w) => document.fonts.load(`${w} "Google Sans"`, 'কK')).concat(['600 16px', '700 16px'].map((w) => document.fonts.load(`${w} "Baloo Da 2"`, 'কK')))) }
