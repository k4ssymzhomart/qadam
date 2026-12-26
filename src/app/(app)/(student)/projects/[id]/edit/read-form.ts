import { getLocale } from 'next-intl/server'
import { cache } from 'react'
import { getWorkForm } from '@/features/works/queries'
import { workIdSchema } from '@/features/works/schemas'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Once per request, for the layout and the page. null for everybody but the author and the team. */
export const readForm = cache(async (id: string) => {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const locale = (await getLocale()) as Locale
  // Anything else in the address would reach the database as an error instead of «not found»
  const valid = workIdSchema.safeParse({ workId: id }).success
  return valid ? getWorkForm(viewer, { id }, locale) : null
})
