import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { toggleShortlist } from '@/features/committee/actions'
import { SearchScreen } from '@/features/committee/components/search-screen'
import { SeatRevoked } from '@/features/committee/components/seat-revoked'
import { committeeHref, parseCommitteeQuery } from '@/features/committee/filters'
import { searchStudents } from '@/features/committee/queries'
import { getActiveSchools } from '@/features/onboarding/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('committee'))('title')} · ${brand.name}` }
}

/** `/committee` (docs/02 §7.21): the students who are open to committees, by what their school has confirmed [F1.3]. */
export default async function CommitteePage({ searchParams }: PageProps<'/committee'>) {
  // Going from tab to tab does not ask the layout again.
  const viewer = await requireOnboarded({ roleHint: 'committee' })
  if (!viewer.isCommittee) return <SeatRevoked />
  const [query, locale] = await Promise.all([searchParams.then(parseCommitteeQuery), getLocale() as Promise<Locale>])
  const [page, schools] = await Promise.all([searchStudents(query, locale), getActiveSchools(locale)])
  // A page of an old address, behind the last student
  if (page.items.length === 0 && query.page > 1) redirect(committeeHref({ ...query, page: 1 }))
  return (
    <SearchScreen
      query={query}
      page={page}
      schools={schools.map(({ id, name }) => ({ id, name }))}
      star={toggleShortlist}
    />
  )
}
