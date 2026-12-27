import { readdir, mkdir, stat } from 'node:fs/promises'
import sharp from 'sharp'
await mkdir('public/art', { recursive: true })
let total = 0, count = 0
for (const file of (await readdir('assets/art')).filter((f) => f.endsWith('.png')).sort()) {
  const name = file.slice(0, -4), size = name === 'rings' ? 1200 : 512, out = `public/art/${name}.webp`
  await sharp(`assets/art/${file}`).resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(out)
  total += (await stat(out)).size; count++
}
// 40 px wide on `/go`, which three hundred phones load in the same minute (docs/04 §3.7): `artSrc` takes these there
for (const name of ['key', 'nametag'])
  await sharp(`assets/art/${name}.png`).resize(120, 120, { fit: 'inside' })
    .webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(`public/art/${name}-120.webp`)
console.log(`convert-art: ${count} files, ${(total / 1024).toFixed(0)} KB`)   // expect 74
