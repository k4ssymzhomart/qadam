import { getLocale } from 'next-intl/server'
import { cache } from 'react'
import { getInitiativeDetail } from '@/features/volunteer/queries'
import { InitiativeId } from '@/features/volunteer/schemas'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Once per request, for the layout and the page. null for everything the reader may not see. */
export const readAction = cache(async (id: string) => {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const locale = (await getLocale()) as Locale
  // Anything else in the address would reach the database as an error instead of «not found»
  const valid = InitiativeId.safeParse({ initiativeId: id }).success
  return valid ? await getInitiativeDetail(id, viewer, locale) : null
})
