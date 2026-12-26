import { getLocale } from 'next-intl/server'
import { cache } from 'react'
import { getWorkPage } from '@/features/works/queries'
import { workIdSchema } from '@/features/works/schemas'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Once per request, for the layout and the page. `work` is null for everything the reader may not see. */
export const readWork = cache(async (id: string) => {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const locale = (await getLocale()) as Locale
  // Anything else in the address would reach the database as an error instead of «not found»
  const valid = workIdSchema.safeParse({ workId: id }).success
  return { viewer, locale, work: valid ? await getWorkPage(viewer, id, locale) : null }
})
