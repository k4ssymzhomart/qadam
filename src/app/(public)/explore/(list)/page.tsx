import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { EventCard } from '@/components/volunteer/event-card'
import { WorkCard } from '@/components/works/work-card'
import { brand } from '@/config/brand'
import { CardGrid } from '@/features/explore/components/card-grid'
import { ExploreControls } from '@/features/explore/components/explore-controls'
import { ExploreEmpty } from '@/features/explore/components/explore-empty'
import { ExploreHero } from '@/features/explore/components/explore-hero'
import { ShowMore } from '@/features/explore/components/explore-more'
import { ExploreSection } from '@/features/explore/components/explore-section'
import { HackathonList } from '@/features/explore/components/hackathon-list'
import { SignupBand } from '@/features/explore/components/signup-band'
import { getShowcase } from '@/features/explore/queries'
import { exploreQuery, parseExplore } from '@/features/explore/state'
import type { ShowcaseList } from '@/features/explore/types'
import { getVisitor } from '@/features/explore/visitor'
import type { Locale } from '@/i18n/locales'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('explore'))('title')} · ${brand.name}` }
}

/** What the schools show to everybody [ROLE1, N6]: works, actions and announcements, never people. */
export default async function ExplorePage({ searchParams }: PageProps<'/explore'>) {
  const [params, locale, visitor, t, tVolunteer] = await Promise.all([
    searchParams,
    getLocale() as Promise<Locale>,
    getVisitor(),
    getTranslations('explore'),
    getTranslations('volunteer'),
  ])
  const state = parseExplore(params)
  const { works, initiatives, hackathons } = await getShowcase(state, locale)

  const { chip } = state
  const all = chip === 'all'
  const lists: ShowcaseList<unknown>[] = [works, initiatives, hackathons]
  const shown = lists.reduce((sum, { items }) => sum + items.length, 0)
  const more = lists.some((list) => list.more)
  // The chip of a list says what it is; only `works` has none
  const quiet = !all && chip !== 'works'
  const next = !all && (more || state.page > 1) && <ShowMore shown={shown} more={more} />

  const [first, ...rest] = [
    works.items.length > 0 && (
      <ExploreSection
        key="works"
        title={quiet ? t(`chip.${chip}`) : t('section.works')}
        quiet={quiet}
        all={all ? 'works' : undefined}
        data-testid="explore-works"
      >
        <CardGrid>
          {works.items.map((work) => (
            <WorkCard key={work.id} as="li" work={work} context="public" />
          ))}
        </CardGrid>
        {next}
      </ExploreSection>
    ),
    initiatives.items.length > 0 && (
      <ExploreSection
        key="initiatives"
        title={t('section.initiatives')}
        quiet={quiet}
        all={all ? 'volunteering' : undefined}
        data-testid="explore-initiatives"
      >
        <CardGrid>
          {initiatives.items.map(({ over, ...initiative }) => (
            <li key={initiative.id} data-testid="event-card" data-id={initiative.id}>
              <EventCard
                initiative={initiative}
                viewer={over ? 'closed' : 'none'}
                // Signing up is on its page: here a guest first reads what it is
                action={over ? <span className="text-small text-muted">{tVolunteer('past')}</span> : <></>}
              />
            </li>
          ))}
        </CardGrid>
        {next}
      </ExploreSection>
    ),
    hackathons.items.length > 0 && (
      <ExploreSection
        key="hackathons"
        title={t('section.hackathons')}
        quiet={quiet}
        all={all ? 'hackathons' : undefined}
        data-testid="explore-hackathons"
      >
        <HackathonList hackathons={hackathons.items} />
        {next}
      </ExploreSection>
    ),
  ].filter((section) => section !== false)

  return (
    <div className="min-h-dvh" data-testid="explore">
      <ExploreHero />
      <ExploreControls state={state} found={all && !exploreQuery(state) ? null : { shown, more }}>
        {!first && <ExploreEmpty state={state} />}
        {/* One list with keys: a section that moves up keeps its open sheet. The band gets a new key with another first
            section, or React would move a section around it, and a dialog that is moved in the page closes. */}
        {first && [first, !visitor && <SignupBand key={`band-${first.key}`} />, ...rest]}
      </ExploreControls>
    </div>
  )
}
