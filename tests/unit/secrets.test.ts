// P7 §8: who may use the secret key, which settings reach the browser, and where a page takes HTML as it is.
import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = globSync('src/**/*.{ts,tsx}').map((file) => [file, readFileSync(file, 'utf8')] as const)
const filesWith = (pattern: RegExp) => source.filter(([, code]) => pattern.test(code)).map(([file]) => file)

/** The key passes every rule of the database. Whoever joins this list reads the row with the session of the viewer first. */
const WITH_THE_KEY = [
  'src/app/api/certificates/[code]/pdf/route.ts', // the stored PDFs
  'src/lib/pdf/certificate-cache.ts',
  'src/features/certificates/actions.ts', // … which go when a certificate is revoked or corrected
  'src/app/api/cron/tick/route.ts',
  'src/features/jobs/job.ts',
  'src/features/notifications/telegram-fanout.ts',
  'src/features/telegram/actions.ts',
  'src/features/telegram/deps.ts',
  'src/features/admin/actions.ts', // the admin confirms an email by hand (P2)
  'src/features/admin/queries.ts',
  'src/features/analytics/track.ts', // events carry a hash instead of a person (P1)
]

describe('secrets', () => {
  it('only these files take the client with the secret key', () => {
    expect(filesWith(/from '@\/lib\/supabase\/admin'|import\('@\/lib\/supabase\/admin'\)/).sort()).toEqual(
      WITH_THE_KEY.toSorted(),
    )
  })

  it('four settings reach the browser, none of them secret', () => {
    const names = source.flatMap(([, code]) => code.match(/NEXT_PUBLIC_\w+/g) ?? [])
    expect([...new Set(names)].sort()).toEqual([
      'NEXT_PUBLIC_E2E',
      'NEXT_PUBLIC_SITE_URL',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'NEXT_PUBLIC_SUPABASE_URL',
    ])
  })

  it('raw HTML is only the QR code that our server has drawn', () => {
    expect(filesWith(/dangerouslySetInnerHTML/)).toEqual(['src/components/qr/qr-svg.tsx'])
  })
})
