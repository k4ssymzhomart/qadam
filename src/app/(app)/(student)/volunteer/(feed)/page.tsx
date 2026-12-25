import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { ConfirmSchoolCard } from '@/features/onboarding/components/confirm-school'
import { FeedControls } from '@/features/volunteer/components/feed-controls'
import { FeedHeader, FeedPage } from '@/features/volunteer/components/feed-header'
import { FeedList, MineList } from '@/features/volunteer/components/feed-list'
import { NothingFound } from '@/features/volunteer/components/feed-more'
import { FirstJoinCelebration } from '@/features/volunteer/components/first-join'
import { EmptyFeed, ProposeButton } from '@/features/volunteer/components/propose'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { parseFeedFilters } from '@/features/volunteer/feed-filters'
import { getFeed, getMine } from '@/features/volunteer/queries'
import { isFiltered } from '@/features/volunteer/sheet-filters'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'
import { formatShortDate, parseAlmatyLocal } from '@/lib/dates'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('volunteer')} · ${brand.name}` }
}

/** `/volunteer` (docs/02 §7.6): actions of the school with one-tap join, and the student's own ones [F2.1, F2.2]. */
export default async function VolunteerPage({ searchParams }: PageProps<'/volunteer'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const [filters, locale] = await Promise.all([searchParams.then(parseFeedFilters), getLocale() as Promise<Locale>])
  const [feed, mine] =
    filters.seg === 'mine' ? [null, await getMine(viewer, locale)] : [await getFeed(filters, viewer, locale), null]
  const limited = !viewer.isStudentMember
  const day = (value?: string) => (value ? formatShortDate(parseAlmatyLocal(`${value}T00:00`)!, locale) : undefined)

  return (
    <FeedPage data-testid="volunteer-page">
      <FeedHeader action={<ProposeButton limited={limited} />} />
      {limited && (
        <div className="px-page pb-3 max-[359px]:px-page-sm lg:px-0 lg:pt-3">
          <ConfirmSchoolCard declined={viewer.membershipDeclined} />
        </div>
      )}
      <FeedControls
        filters={filters}
        total={feed && feed.total}
        dates={{ from: day(filters.from), to: day(filters.to) }}
      >
        {mine ? (
          <MineList mine={mine} />
        ) : feed.total > 0 ? (
          <FeedList feed={feed} />
        ) : isFiltered(filters) ? (
          <NothingFound />
        ) : (
          <EmptyFeed limited={limited} />
        )}
      </FeedControls>
      {/* The card of the first action may leave the list with the last free place */}
      <FirstJoinCelebration />
      <RefreshOnReturn />
    </FeedPage>
  )
}
