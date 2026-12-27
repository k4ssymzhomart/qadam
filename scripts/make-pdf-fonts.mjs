// The three cuts of Inter that the PDF files carry (docs/03 §14.4). Run it once, and again when the letters change:
//   node scripts/make-pdf-fonts.mjs
// In: `assets/fonts/src/Inter[opsz,wght].ttf` (Google Fonts, ofl/inter, SIL Open Font License); out: `assets/fonts/*.pdf.ttf`.
import { access, mkdir, writeFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import subsetFont from 'subset-font'

const SOURCE = 'assets/fonts/src/Inter[opsz,wght].ttf'
const OUT = 'assets/fonts'
const CUTS = { Regular: 400, SemiBold: 600, Bold: 700 }

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)).join('')
/** Latin, Cyrillic with every Kazakh letter, and the signs our own texts use */
const CHARS = range(0x20, 0x7e) + range(0xa0, 0x17f) + range(0x400, 0x4ff) + '№₸«»—–…·•’“”'
/** What titles of research bring along: Greek letters, CO₂, m³, signs of mathematics and other quotation marks */
const RESEARCH = range(0x370, 0x3ff) + range(0x2070, 0x208e) + '‐‑‒―‘‚„‹›′″−×÷±≈≠≤≥∞√∑∆→←↑↓'

export const instance = (font, wght) =>
  subsetFont(font, CHARS + RESEARCH, {
    targetFormat: 'sfnt',
    variationAxes: { wght, opsz: 14 },
    // pdf-lib writes one glyph per letter and never moves one: ligatures and kerning would only make the file larger.
    keepFeatures: [],
  })

if (import.meta.main) {
  try {
    await access(SOURCE)
  } catch {
    console.error(
      `make-pdf-fonts: ${SOURCE} is missing. Put the file there (the owner approves the download), then run again.`,
    )
    process.exit(1)
  }
  const font = await readFile(SOURCE)
  await mkdir(OUT, { recursive: true })
  for (const [name, wght] of Object.entries(CUTS)) {
    const cut = await instance(font, wght)
    await writeFile(path.join(OUT, `Inter-${name}.pdf.ttf`), cut)
    console.log(`make-pdf-fonts: Inter-${name}.pdf.ttf, ${Math.round(cut.length / 1024)} KB`)
  }
}
