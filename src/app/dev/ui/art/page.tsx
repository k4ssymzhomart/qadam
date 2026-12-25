import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Art } from '@/components/ui/art'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { onViolet, type ArtName } from '@/config/art'

// Every ArtName at 64 on white and, unless unsafe, on violet with its class (P1-S3). The registry keeps its lists
// private (docs/02 §4.2 verbatim), so the page reads the names from the source file.
function artNames(): ArtName[] {
  const source = readFileSync(join(process.cwd(), 'src/config/art.ts'), 'utf8')
  return [...source.matchAll(/const (SAFE|MODERATE|UNSAFE) = \[([^\]]*)\]/g)].flatMap((m) =>
    [...(m[2] ?? '').matchAll(/'([^']+)'/g)].map((x) => x[1] as ArtName),
  )
}

export default function ArtPage() {
  const names = artNames()
  return (
    <main id="main" className="flex flex-col gap-8 px-page py-8 lg:px-page-lg">
      <h1 className="text-title">3D-арт · {names.length} файлов</h1>
      <section data-testid="art-off-family" className="flex flex-col gap-3">
        <h2 className="text-heading">Неактивные иконки (docs/02 §4.5 п. 5)</h2>
        <div className="flex items-center gap-6">
          <figure className="flex flex-col items-center gap-1">
            <Art name="sneaker" size={28} off />
            <figcaption className="text-small text-muted">sneaker · art-off</figcaption>
          </figure>
          <figure className="flex flex-col items-center gap-1">
            <Art name="tab-home" size={28} off />
            <figcaption className="text-small text-muted">tab-home-off.webp</figcaption>
          </figure>
        </div>
      </section>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
        {names.map((name) => {
          const cls = onViolet(name)
          return (
            <li key={name} data-testid={`art-${name}`} className="flex flex-col gap-2 rounded-card bg-mist p-3">
              <div className="flex gap-2">
                <div className="flex size-20 items-center justify-center rounded-field bg-white">
                  <Art name={name} size={64} />
                </div>
                {cls !== 'unsafe' ? (
                  <div
                    data-surface="violet"
                    className="relative isolate flex size-20 items-center justify-center overflow-hidden rounded-field bg-violet"
                  >
                    <RepsPattern scale="sm" />
                    <Art name={name} size={64} />
                  </div>
                ) : (
                  <div className="flex size-20 items-center justify-center rounded-field bg-lilac text-small text-muted">
                    —
                  </div>
                )}
              </div>
              <p className="text-small-strong">{name}</p>
              <p className="text-small text-muted">{cls}</p>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
