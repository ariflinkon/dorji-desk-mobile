import { APP } from './env'
import { keys, setKey } from './api'

/** What only the phone app can do. In a browser each of these says so, and the page offers what a browser has. */
type Paper = { print(o: { name: string }): Promise<void>; printers(): Promise<{ printers: { name: string; address: string }[] }>; send(o: { address: string; data: string }): Promise<void>; contact(): Promise<{ name: string; phone: string }> }
let paper: Paper | null = null

export async function openApp(onLink: (url: string) => void, onBack: () => void, onPause: (away: boolean) => void) {
  if (!APP) return
  const [{ registerPlugin }, { SecureStorage }, { App }] = await Promise.all([import('@capacitor/core'), import('@aparajita/capacitor-secure-storage'), import('@capacitor/app')])
  // A plugin answers to every name that is asked of it, also to `then`, so it is never what a promise ends in.
  paper = registerPlugin<Paper>('Paper')
  await SecureStorage.setKeyPrefix('dorji_')
  keys.save = async (name, key) => { if (key === null) await SecureStorage.remove(name); else await SecureStorage.set(name, key) }
  keys.login = ((await SecureStorage.get('login')) as string | null) ?? null
  keys.device = ((await SecureStorage.get('device')) as string | null) ?? null
  void App.addListener('appUrlOpen', ({ url }) => onLink(url))
  void App.addListener('backButton', onBack)
  void App.addListener('appStateChange', ({ isActive }) => onPause(!isActive))
  const first = await App.getLaunchUrl()
  if (first?.url) onLink(first.url)
}
export async function shown() { if (APP) { const { SplashScreen } = await import('@capacitor/splash-screen'); await SplashScreen.hide() } }
export async function leaveApp() { if (APP) { const { App } = await import('@capacitor/app'); await App.minimizeApp() } }
export async function openOutside(url: string) { if (APP && /^https:/.test(url) && !/^https:\/\/wa\.me/.test(url)) { const { Browser } = await import('@capacitor/browser'); await Browser.open({ url }) } else if (APP) window.open(url, '_system'); else window.open(url, '_blank', 'noopener') }
export async function closeOutside() { if (APP) { const { Browser } = await import('@capacitor/browser'); await Browser.close().catch(() => {}) } }
export { setKey }

// ------------------------------------------------------------------ paper
export const nativePrint = async (name: string) => { if (!paper) return false; await paper.print({ name }); return true }
export const printers = async () => (paper ? (await paper.printers()).printers : [])
export const toPrinter = async (address: string, data: Uint8Array) => { await paper!.send({ address, data: base64(data) }) }
export function base64(data: Uint8Array) { let s = ''; for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000)); return btoa(s) }

// ------------------------------------------------------------------ contacts
type Picker = { select(p: string[], o: object): Promise<{ name?: string[]; tel?: string[] }[]> }
const web = () => (navigator as unknown as { contacts?: Picker }).contacts
export const canContact = () => APP || !!web()?.select
export async function contact(): Promise<{ name: string; phone: string } | null> {
  try {
    if (paper) return await paper.contact()
    const [one] = (await web()?.select(['name', 'tel'], { multiple: false })) ?? []
    return one ? { name: one.name?.[0] ?? '', phone: one.tel?.[0] ?? '' } : null
  } catch { return null }
}

// ------------------------------------------------------------------ files that leave the app
export async function share(blob: Blob, name: string, text?: string): Promise<boolean> {
  if (APP) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: name, data: base64(new Uint8Array(await blob.arrayBuffer())), directory: Directory.Cache })
    await Share.share({ files: [uri], ...(text ? { text } : {}) }).catch(() => {})                     // closing the list is no mistake
    return true
  }
  const file = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], ...(text ? { text } : {}) }).catch(() => {}); return true }
  download(blob, name)
  return false
}
export function download(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
/** In a browser a file is saved; the app hands it to the list of the phone, where it can be saved or sent. */
export const give = (blob: Blob, name: string) => (APP ? share(blob, name) : Promise.resolve(download(blob, name)))
export async function shareText(text: string) { if (APP) { const { Share } = await import('@capacitor/share'); await Share.share({ text }).catch(() => {}); return true } if (navigator.share) { await navigator.share({ text }).catch(() => {}); return true } await navigator.clipboard?.writeText(text).catch(() => {}); return false }

// ------------------------------------------------------------------ finger or face
export async function hasFinger() { if (!APP) return false; const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth'); return (await BiometricAuth.checkBiometry()).isAvailable }
export async function finger(reason: string) { if (!APP) return false; const { BiometricAuth } = await import('@aparajita/capacitor-biometric-auth'); try { await BiometricAuth.authenticate({ reason, allowDeviceCredential: false }); return true } catch { return false } }

// ------------------------------------------------------------------ a word in the morning, also without internet
export async function remind(notes: { at: Date; title: string; body: string }[]) {
  if (!APP) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const old = await LocalNotifications.getPending()
  if (old.notifications.length) await LocalNotifications.cancel({ notifications: old.notifications.map(({ id }) => ({ id })) })
  if (!notes.length || (await LocalNotifications.requestPermissions()).display !== 'granted') return
  await LocalNotifications.schedule({ notifications: notes.map((n, i) => ({ id: i + 1, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true } })) })
}
