// postinstall: self-host the zxing WASM for the QR scanner (docs/03 §3.4, §17.4). The ponyfill's `ZXING_WASM_VERSION`
// names the folder it asks for, so the folder carries the version of the package the file came from.
import { copyFile, mkdir, readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** `zxing-wasm` does not export its package.json: resolve an entry, then walk up to the package's own folder. */
function resolvePackage(name, entry, from) {
  try {
    let dir = dirname(createRequire(from).resolve(entry))
    while (!existsSync(join(dir, 'package.json')) || !dir.endsWith(join('node_modules', name))) {
      if (dir === dirname(dir)) return null
      dir = dirname(dir)
    }
    return dir
  } catch {
    return null
  }
}

function findZxing() {
  const direct = join(root, 'node_modules/zxing-wasm')
  if (existsSync(join(direct, 'package.json'))) return direct
  // Without the direct dependency pnpm keeps it beside barcode-detector only
  const detector = resolvePackage('barcode-detector', 'barcode-detector/ponyfill', join(root, 'package.json'))
  return detector && resolvePackage('zxing-wasm', 'zxing-wasm/reader', join(detector, 'package.json'))
}

const source = findZxing()
if (!source) {
  console.log('copy-zxing-wasm: zxing-wasm is not installed, nothing to copy')
  process.exit(0)
}
const { version } = JSON.parse(await readFile(join(source, 'package.json'), 'utf8'))
const target = join(root, 'public/vendor/zxing', version, 'zxing_reader.wasm')
await mkdir(dirname(target), { recursive: true })
await copyFile(join(source, 'dist/reader/zxing_reader.wasm'), target)
console.log(`copy-zxing-wasm: ${relative(root, target)} (${(await stat(target)).size} bytes)`)
