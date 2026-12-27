// The public check of a code (P7-S2), the same for the page /verify/[code] and for the committee's sheet.
// `verify_certificate` answers everybody: whatever leaves this file is what a stranger may know.
import 'server-only'
import { getLocale } from 'next-intl/server'
import { track } from '@/features/analytics/track'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { formatDateWithYear, formatNumber, formatShortDateWithYear, formatTime } from '@/lib/dates'
import { getSiteUrl } from '@/lib/site-url'
import { createClient } from '@/lib/supabase/server'
import { normalizeCertificateCode } from './code'
import { fieldsOf, partnersIn, schoolIn, words } from './snapshot'
import type { VerifyView } from './staff-types'

/** The address in the QR and behind «Скопировать ссылку для проверки» */
export const verifyUrl = (code: string): string => `${getSiteUrl()}/verify/${code}`

/** `typed` may be anything, also what stands in the address. */
export async function getVerifyView(typed: string, locale: Locale, now: Date = new Date()): Promise<VerifyView> {
  const day = (one: Locale) => formatShortDateWithYear(now, one)
  const checkedAt = { date: { ru: day('ru'), kk: day('kk'), en: day('en') }, time: formatTime(now, locale) }
  const code = normalizeCertificateCode(typed)
  if (!code) return { status: 'not_found', checkedAt }
  const supabase = await createClient()
  const { data, error, status } = await supabase.rpc('verify_certificate', { p_code: code })
  if (error) {
    if (status === 429) return { status: 'rate_limited' }
    console.error({ scope: 'certificates.verify', code: error.code })
    return { status: 'error' }
  }
  const [row] = data
  if (!row) return { status: 'not_found', checkedAt }
  if (row.status === 'revoked')
    return {
      status: 'revoked',
      code: row.code,
      revokedOn: row.revoked_at && formatDateWithYear(row.revoked_at, locale),
      byOwner: row.revoked_reason === 'owner_request',
      checkedAt,
    }

  const school = schoolIn(row.school, locale)
  const signatory = fieldsOf(row.signatory)
  return {
    status: 'valid',
    code: row.code,
    kind: row.kind,
    title: row.title,
    holder: row.holder,
    hoursLabel: row.hours ? formatNumber(row.hours, locale) : null,
    issuedOn: formatDateWithYear(row.issued_at, locale),
    school,
    signatory: [words(signatory.name), words(signatory.title)].filter(Boolean).join(', ') || null,
    // The school stands among them for its seal; its name alone is said already.
    partners: partnersIn(supabase, row.partners, locale).filter(({ name, sealUrl }) => sealUrl || name !== school),
    checkedAt,
  }
}

/** `certificate_verified` (docs/01 §12.2): what the answer was and who asked, never the code. */
export async function trackCheck({ status }: VerifyView, viewer: Viewer | null): Promise<void> {
  if (status === 'rate_limited' || status === 'error') return
  await track(
    'certificate_verified',
    {
      result: status,
      source: viewer?.isCommittee ? 'committee' : viewer?.schoolId ? 'school' : 'public_external',
    },
    viewer
      ? { userId: viewer.id, role: viewer.role, schoolId: viewer.schoolId, grade: viewer.grade, locale: viewer.locale }
      : { locale: await getLocale() },
  )
}
