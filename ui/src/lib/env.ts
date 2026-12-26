/** Where the app runs, and who it belongs to until the server says more. */
export type Brand = { name: string; name_en: string; title: string; title_en: string; pictures: Record<string, string | null>; colours: { main: string; accent: string; deep: string; ground: string; ink: string }; fonts: { text: string; head: string } }

const given = typeof document === 'undefined' ? null : document.getElementById('given')
const page = given ? (JSON.parse(given.textContent ?? '{}') as { base: string; brand: Brand }) : null
export const APP: boolean = typeof __APP__ !== 'undefined' && __APP__
export const BASE: string = (APP ? import.meta.env.VITE_BASE : (page?.base ?? '')).replace(/\/$/, '')
const own: Brand = { name: 'দর্জি ও টেইলার্স', name_en: 'Dorji & Tailors', title: 'দর্জি ও টেইলার্স', title_en: 'Dorji & Tailors', pictures: {}, colours: { main: '#00585E', accent: '#F5B700', deep: '#003F44', ground: '#F3F6F5', ink: '#14262B' }, fonts: { text: 'google-sans', head: 'baloo-da-2' } }

export const keep = {
  get<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem(`dorji:${key}`) ?? 'null') as T } catch { return null } },
  set(key: string, value: unknown) { try { if (value == null) localStorage.removeItem(`dorji:${key}`); else localStorage.setItem(`dorji:${key}`, JSON.stringify(value)) } catch { /* a full or closed store only costs the memory of this choice */ } },
}
export let brand: Brand = page?.brand ?? keep.get<Brand>('brand') ?? own
export function setBrand(next: Brand) { brand = next; keep.set('brand', next) }

export const uid = (): string => crypto.randomUUID()
export function token(length = 24) { const all = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(length))].map((n) => all[n % all.length]).join('') }
/** This very phone or browser, for the letter in front of memo numbers. */
export function phoneId() { let id = keep.get<string>('phone'); if (!id) keep.set('phone', (id = uid())); return id }
export async function sha(text: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('') }
/** Slow on purpose: a short PIN must cost something to guess. */
export async function pinHash(pin: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  return [...new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 120000 }, key, 256))].map((b) => b.toString(16).padStart(2, '0')).join('')
}
