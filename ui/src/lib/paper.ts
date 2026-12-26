import QR from 'qrcode'
import { brand } from './env'
import { paperFonts } from './look'
import { nativePrint, toPrinter } from './native'

/**
 * Everything that is printed is drawn on a canvas in the letters of the shop: a memo looks the same on a thermal roll, on A4, in a PDF and in
 * WhatsApp, and a printer needs to know no Bangla. Rows go down the page one after another; between two rows a page may end.
 */
type Style = { size?: number; bold?: boolean; head?: boolean; align?: 'left' | 'right' | 'center'; color?: string }
type Op = (g: CanvasRenderingContext2D, y: number) => void
export class Paper {
  private rows: { h: number; draw: Op }[] = []
  private g = document.createElement('canvas').getContext('2d')!
  readonly unit: number
  /** `width` in dots of the printer; `unit` is the size of ordinary letters. Black alone for a thermal roll. */
  constructor(readonly width: number, readonly black = false, readonly pad = black ? 4 : Math.round(width * 0.055), unit?: number) { this.unit = unit ?? (black ? (width < 450 ? 21 : 25) : Math.round(width / 46)) }
  private font(s: Style) { const f = paperFonts(), size = Math.round(this.unit * (s.size ?? 1)); return { css: `${s.head ? 700 : s.bold ? 600 : this.black ? 500 : 400} ${size}px ${s.head ? f.head : f.text}, sans-serif`, size } }
  private cut(text: string, wide: number): string[] {
    const out: string[] = []
    for (const part of String(text).split('\n')) {
      let line = ''
      for (const word of part.split(' ')) {
        let w = word; const next = line ? `${line} ${w}` : w
        if (this.g.measureText(next).width <= wide) { line = next; continue }
        if (line) out.push(line)
        while (this.g.measureText(w).width > wide && w.length > 1) { let n = w.length; while (n > 1 && this.g.measureText(w.slice(0, n)).width > wide) n--; while (n > 1 && /[\u0981-\u0983\u09bc-\u09cd\u09d7]/.test(w[n])) n--; out.push(w.slice(0, n)); w = w.slice(n) }
        line = w
      }
      out.push(line)
    }
    return out
  }
  get inner() { return this.width - this.pad * 2 }
  /** Several texts beside each other; `at` and `wide` are parts of the width. */
  cells(cells: { text: string; at: number; wide: number; style?: Style }[], gap = 0) {
    const all = cells.map((c) => { const f = this.font(c.style ?? {}); this.g.font = f.css; return { ...c, f, lines: this.cut(c.text, c.wide * this.inner - (c.at > 0 ? 4 : 0)) } })
    const h = Math.max(...all.map((c) => c.lines.length * c.f.size * 1.5)) + gap * this.unit
    this.rows.push({ h, draw: (g, y) => { for (const c of all) { g.font = c.f.css; g.fillStyle = this.black ? '#000' : (c.style?.color ?? '#14262B'); g.textAlign = c.style?.align ?? 'left'; g.textBaseline = 'middle'; const x = this.pad + this.inner * (c.style?.align === 'right' ? c.at + c.wide : c.style?.align === 'center' ? c.at + c.wide / 2 : c.at); c.lines.forEach((l, i) => g.fillText(l, x, y + (i + 0.53) * c.f.size * 1.5)) } } })
    return this
  }
  text(text: string, style: Style = {}, gap = 0) { return text ? this.cells([{ text, at: 0, wide: 1, style }], gap) : this }
/** The right side gets the room it needs, up to two thirds, so that a number or a date is not broken in two. */
  pair(left: string, right: string, style: Style = {}) {
    this.g.font = this.font(style).css
    const need = Math.min(0.68, Math.max(0.15, (this.g.measureText(right).width + 8) / this.inner))
    return this.cells([{ text: left, at: 0, wide: 1 - need - 0.02, style: { ...style, align: 'left' } }, { text: right, at: 1 - need, wide: need, style: { ...style, align: 'right' } }])
  }
  table(cols: { title: string; wide: number; right?: boolean }[], rows: (string | number)[][], foot?: (string | number)[]) {
    const put = (r: (string | number)[], style: Style) => { let at = 0; this.cells(cols.map((c, i) => { const x = at; at += c.wide; return { text: String(r[i] ?? ''), at: x, wide: c.wide, style: { ...style, align: c.right ? 'right' as const : 'left' as const } } }), 0.25) }
    put(cols.map((c) => c.title), { bold: true, size: 0.9 }); this.rule()
    for (const r of rows) { put(r, {}); if (!this.black) this.rule('#D5DEDC') }
    if (foot) { this.rule(); put(foot, { bold: true }) }
    return this
  }
  rule(color = '#14262B', dash = false) { this.rows.push({ h: this.unit * 0.5, draw: (g, y) => { g.strokeStyle = this.black ? '#000' : color; g.lineWidth = this.black ? 2 : Math.max(1, this.width / 1000); g.setLineDash(dash ? [8, 6] : []); g.beginPath(); g.moveTo(this.pad, y + this.unit * 0.25); g.lineTo(this.width - this.pad, y + this.unit * 0.25); g.stroke(); g.setLineDash([]) } }); return this }
  gap(n = 1) { this.rows.push({ h: this.unit * n, draw: () => {} }); return this }
  picture(img: CanvasImageSource & { width: number; height: number }, wide: number, align: 'left' | 'center' | 'right' = 'center', high?: number) {
    const w = this.inner * wide, h = high ? this.unit * high : (w * img.height) / img.width, by = Math.min(w / img.width, h / img.height), iw = img.width * by, ih = img.height * by
    this.rows.push({ h: ih, draw: (g, y) => { g.imageSmoothingEnabled = iw < img.width; g.drawImage(img, align === 'left' ? this.pad : align === 'right' ? this.width - this.pad - iw : (this.width - iw) / 2, y, iw, ih) } }); return this
  }
  /** Something drawn by hand, such as a garment with its measures. */
  own(h: number, draw: (g: CanvasRenderingContext2D, x: number, y: number, w: number) => void) { this.rows.push({ h, draw: (g, y) => { g.save(); draw(g, this.pad, y, this.inner); g.restore() } }); return this }
  qr(text: string, wide = 0.36, align: 'left' | 'center' | 'right' = 'center') { return this.picture(qrCanvas(text), wide, align) }
  /** One long page, as for a roll. */
  roll() { const h = Math.ceil(this.rows.reduce((a, r) => a + r.h, this.pad * 2)); return this.sheet(this.rows, h) }
  /** Pages of a fixed height in proportion to the width: A4 is 1.414. */
  pages(by = 1.414) {
    const high = Math.round(this.width * by), all: HTMLCanvasElement[] = []; let page: typeof this.rows = [], used = this.pad * 2
    for (const r of this.rows) { if (used + r.h > high && page.length) { all.push(this.sheet(page, high)); page = []; used = this.pad * 2 } page.push(r); used += r.h }
    if (page.length) all.push(this.sheet(page, high))
    return all
  }
  private sheet(rows: typeof this.rows, h: number) { const c = document.createElement('canvas'); c.width = this.width; c.height = h; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h); let y = this.pad; for (const r of rows) { r.draw(g, y); y += r.h } return c }
}
export function qrCanvas(text: string) { const q = QR.create(text, { errorCorrectionLevel: 'M' }).modules, n = q.size, by = 8, c = document.createElement('canvas'); c.width = c.height = (n + 2) * by; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.get(y, x)) g.fillRect((x + 1) * by, (y + 1) * by, by, by); return c }
export const mainColour = () => brand.colours.main

const toBlob = (c: HTMLCanvasElement, type = 'image/png', q?: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), type, q))
export const png = (c: HTMLCanvasElement) => toBlob(c)
/** Pages under each other in one picture. */
export function joined(all: HTMLCanvasElement[]) { if (all.length === 1) return all[0]; const c = document.createElement('canvas'); c.width = all[0].width; c.height = all.reduce((a, p) => a + p.height, 0); const g = c.getContext('2d')!; let y = 0; for (const p of all) { g.drawImage(p, 0, y); y += p.height } return c }
/** A PDF of whole-page pictures, `mm` wide. */
export async function pdf(all: HTMLCanvasElement[], mm = 210): Promise<Blob> {
  const parts: (string | Uint8Array)[] = [], at: number[] = []; let size = 0
  const enc = new TextEncoder(), put = (x: string | Uint8Array) => { parts.push(x); size += typeof x === 'string' ? enc.encode(x).length : x.length }
  const obj = (n: number, x: string) => { at[n] = size; put(`${n} 0 obj\n${x}\nendobj\n`) }
  put('%PDF-1.4\n%\u00e2\u00e3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${all.length}/Kids[${all.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`)
  for (const [i, c] of all.entries()) {
    const n = 3 + i * 3, w = ((mm / 25.4) * 72).toFixed(2), h = ((((mm / 25.4) * 72) * c.height) / c.width).toFixed(2), jpg = new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.92)).arrayBuffer()), draw = `q ${w} 0 0 ${h} 0 0 cm /P Do Q`
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</P ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`); obj(n + 1, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`)
    at[n + 2] = size; put(`${n + 2} 0 obj\n<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); put(jpg); put('\nendstream\nendobj\n')
  }
  const start = size, count = 3 + all.length * 3
  put(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}
/** The print window of the computer or phone. */
export async function print(all: HTMLCanvasElement[], name: string) {
  const box = document.getElementById('print')!
  box.replaceChildren(...(await Promise.all(all.map(async (c) => { const img = new Image(); img.src = URL.createObjectURL(await png(c)); await img.decode(); return img }))))
  if (!(await nativePrint(name))) window.print()
}

// ------------------------------------------------------------------ thermal printers
/** Dots, 1 is black. Grey is spread out, so a logo still shows. */
export function dots(c: HTMLCanvasElement): { wide: number; high: number; data: Uint8Array } {
  const { width: w, height: h } = c, px = c.getContext('2d')!.getImageData(0, 0, w, h).data, grey = new Float32Array(w * h), wide = Math.ceil(w / 8), data = new Uint8Array(wide * h)
  for (let i = 0; i < w * h; i++) grey[i] = px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, on = grey[i] < 140, err = grey[i] - (on ? 0 : 255); if (on) data[y * wide + (x >> 3)] |= 128 >> (x & 7); if (grey[i] > 12 && grey[i] < 243) { if (x + 1 < w) grey[i + 1] += (err * 7) / 16; if (y + 1 < h) { if (x) grey[i + w - 1] += (err * 3) / 16; grey[i + w] += (err * 5) / 16; if (x + 1 < w) grey[i + w + 1] += err / 16 } } }
  return { wide, high: h, data }
}
/** ESC/POS: the picture in strips of 128 lines, then paper to tear off. */
export function escpos(c: HTMLCanvasElement): Uint8Array {
  const { wide, high, data } = dots(c), out: number[][] = [[0x1b, 0x40]]
  for (let y = 0; y < high; y += 128) { const n = Math.min(128, high - y); out.push([0x1d, 0x76, 0x30, 0, wide & 255, wide >> 8, n & 255, n >> 8, ...data.subarray(y * wide, (y + n) * wide)]) }
  out.push([0x1b, 0x64, 4, 0x1d, 0x56, 1]); return Uint8Array.from(out.flat())
}
type Gatt = { writeValueWithoutResponse?(d: BufferSource): Promise<void>; writeValue(d: BufferSource): Promise<void>; properties: { write: boolean; writeWithoutResponse: boolean } }
type Device = { name?: string; gatt: { connected: boolean; connect(): Promise<{ getPrimaryServices(): Promise<{ getCharacteristics(): Promise<Gatt[]> }[]> }> } }
let device: Device | null = null
const bluetooth = () => (navigator as unknown as { bluetooth?: { requestDevice(o: object): Promise<Device> } }).bluetooth
export const webBluetooth = () => !!bluetooth()
/** To the printer that was chosen: a paired one in the phone app, one from the list of the browser on a computer. */
export async function thermal(c: HTMLCanvasElement, address: string | null) {
  const data = escpos(c)
  if (address) return toPrinter(address, data)
  const all = ['000018f0-0000-1000-8000-00805f9b34fb', '0000ff00-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2']
  device ??= await bluetooth()!.requestDevice({ acceptAllDevices: true, optionalServices: all })
  const server = await device.gatt.connect(); let to: Gatt | null = null
  for (const s of await server.getPrimaryServices()) for (const x of await s.getCharacteristics()) if (!to && (x.properties.write || x.properties.writeWithoutResponse)) to = x
  if (!to) { device = null; throw new Error('no printer') }
  for (let i = 0; i < data.length; i += 180) { const part = data.slice(i, i + 180); if (to.properties.writeWithoutResponse && to.writeValueWithoutResponse) { await to.writeValueWithoutResponse(part); await new Promise((r) => setTimeout(r, 12)) } else await to.writeValue(part) }
}
