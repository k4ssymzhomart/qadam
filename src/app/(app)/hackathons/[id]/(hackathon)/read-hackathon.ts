import { getLocale } from 'next-intl/server'
import { cache } from 'react'
import { getHackathonPage } from '@/features/hackathons/queries'
import { hackathonIdSchema } from '@/features/hackathons/schemas'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

/** Once per request, for the layout and the page. `hackathon` is null for everything the reader may not see. */
export const readHackathon = cache(async (id: string) => {
  const viewer = await requireOnboarded()
  const locale = (await getLocale()) as Locale
  // Anything else in the address would reach the database as an error instead of «not found»
  const valid = hackathonIdSchema.safeParse({ id }).success
  return { viewer, hackathon: valid ? await getHackathonPage(viewer, id, locale) : null }
})
