import { getLocale } from 'next-intl/server'
import { cache } from 'react'
import { getTeamPage } from '@/features/teams/queries'
import { teamIdSchema } from '@/features/teams/schemas'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Once per request, for the layout and the page. `team` is null for everything the reader may not see. */
export const readTeam = cache(async (id: string) => {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const locale = (await getLocale()) as Locale
  // Anything else in the address would reach the database as an error instead of «not found»
  const valid = teamIdSchema.safeParse({ teamId: id }).success
  return { viewer, team: valid ? await getTeamPage(viewer, id, locale) : null }
})
