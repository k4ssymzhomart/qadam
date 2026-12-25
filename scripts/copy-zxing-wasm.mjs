// postinstall: self-host the zxing WASM for the QR scanner (docs/03 §3.4, §17.4).
// No-op until P3 installs barcode-detector (which brings zxing-wasm).
import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'

const pkgPath = 'node_modules/zxing-wasm/package.json'
if (!existsSync(pkgPath)) {
  console.log('zxing-wasm not installed yet (P3)')
  process.exit(0)
}
const { version } = JSON.parse(await readFile(pkgPath, 'utf8'))
const outDir = `public/vendor/zxing/${version}`
await mkdir(outDir, { recursive: true })
await copyFile('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', `${outDir}/zxing_reader.wasm`)
console.log(`copy-zxing-wasm: ${outDir}/zxing_reader.wasm`)
