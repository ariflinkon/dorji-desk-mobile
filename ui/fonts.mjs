// Copies the letters a shop can choose from their packages to our own server: npm run fonts
import { copyFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
const at = (path) => new URL(path, import.meta.url)
mkdirSync(at('../public/brand-fonts'), { recursive: true })
let count = 0
for (const [key, font] of Object.entries(JSON.parse(readFileSync(at('../resources/fonts.json'), 'utf8')))) {
  const from = `node_modules/@fontsource/${key}/`
  for (const weight of font.weights) for (const part of ['bengali', 'latin']) { copyFileSync(at(`${from}files/${key}-${part}-${weight}-normal.woff2`), at(`../public/brand-fonts/${key}-${part}-${weight}.woff2`)); count++ }
  if (existsSync(at(`${from}LICENSE`))) copyFileSync(at(`${from}LICENSE`), at(`../public/brand-fonts/${key}-LICENSE.txt`))
}
console.log(`${count} files of letters`)
