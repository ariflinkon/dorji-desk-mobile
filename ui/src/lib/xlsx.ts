import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

/** Excel files, written and read here so that lists work without internet. Only what a list needs: rows of words and numbers. */
export type Cell = string | number | null | undefined
export type Table = { name: string; rows: Cell[][] }
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const col = (n: number): string => (n >= 26 ? col(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26))
export function toXlsx(tables: Table[]): Blob {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const names = tables.map((x, i) => esc(x.name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31)) || `Sheet${i + 1}`)
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tables.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8(`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${tables.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${tables.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8(`${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>`),
  }
  tables.forEach((x, i) => {
    const wide = x.rows.reduce<number[]>((w, r) => { r.forEach((c, k) => { w[k] = Math.min(44, Math.max(w[k] ?? 9, String(c ?? '').length + 2)) }); return w }, [])
    const rows = x.rows.map((r, y) => `<row r="${y + 1}">${r.map((c, k) => { const at = `${col(k)}${y + 1}`, s = y === 0 ? ' s="1"' : ''; return c == null || c === '' ? '' : typeof c === 'number' ? `<c r="${at}"${s}><v>${c}</v></c>` : `<c r="${at}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>` }).join('')}</row>`).join('')
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`${head}<worksheet xmlns="${main}"><cols>${wide.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('') || '<col min="1" max="1" width="9"/>'}</cols><sheetData>${rows}</sheetData></worksheet>`)
  })
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}
const un = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&amp;/g, '&')
const words = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => un(m[1])).join('')
/** The rows of the first sheet of an .xlsx, or of a .csv. */
export function fromSheet(data: Uint8Array): string[][] {
  if (data[0] !== 0x50 || data[1] !== 0x4b) return new TextDecoder().decode(data).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim()).map((l) => { const out: string[] = []; for (const m of l.matchAll(/(?:^|[,;\t])(?:"((?:[^"]|"")*)"|([^,;\t]*))/g)) out.push((m[1]?.replace(/""/g, '"') ?? m[2] ?? '').trim()); return out })
  const files = unzipSync(data, { filter: (f) => /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(f.name) && f.originalSize < 30e6 })
  const shared = files['xl/sharedStrings.xml'] ? [...strFromU8(files['xl/sharedStrings.xml']).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => words(m[1])) : []
  const first = Object.keys(files).filter((n) => n.includes('worksheets')).sort((a, b) => parseInt(a.replace(/\D/g, '')) - parseInt(b.replace(/\D/g, '')))[0]
  if (!first) return []
  return [...strFromU8(files[first]).matchAll(/<(?:\w+:)?row[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)].map((r) => {
    const out: string[] = []
    for (const c of r[1].matchAll(/<(?:\w+:)?c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const at = /r="([A-Z]+)\d+"/.exec(c[1])?.[1]; const k = at ? [...at].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : out.length
      const v = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] ?? '')?.[1]
      out[k] = (/t="s"/.test(c[1]) ? shared[+(v ?? -1)] : /t="inlineStr"/.test(c[1]) ? words(c[2] ?? '') : un(v ?? '')) ?? ''
    }
    return Array.from(out, (x) => (x ?? '').trim())
  }).filter((r) => r.some(Boolean))
}
