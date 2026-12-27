import { useTranslations } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { HackathonCard } from '@/components/hackathons/hackathon-card'
import { AppHeader } from '@/components/shell/app-header'
import { TeamCallCard } from '@/components/teams/team-call-card'
import { DataTable } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeader } from '@/components/ui/section-header'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusPill } from '@/components/ui/status-pill'
import { TextLink } from '@/components/ui/text-link'
import { WorkCard } from '@/components/works/work-card'
import { getHackathonCards } from '@/features/hackathons/queries'
import { getTeamsFeed } from '@/features/teams/queries'
import { FeedPage } from '@/features/volunteer/components/feed-header'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import { cn } from '@/lib/cn'
import type { ProjectsState } from '../feed-state'
import { getCallWorks, getWorksFeed } from '../queries'
import type { WorkCardItem } from '../types'
import { NoWorksFound, ProjectsControls, ShowMoreWorks } from './projects-controls'
import { NewWork, NoWorksYet, OpenTeamCall, SchoolCard } from './projects-start'

/** 2 columns from 768 px, 3 on the desktop (docs/02 §7.9). The cards of one row are equally tall. */
const GRID = 'grid gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-6'

/** The root bar and the title. The title row is its own: «+» stays beside it on phones too. */
function ProjectsHeader({ action }: { action?: ReactNode }) {
  const title = useTranslations('projects')('title')
  return (
    <>
      <AppHeader variant="root" title={title} hideTitle />
      <div className="flex min-h-15 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-page pt-2 pb-2 max-[359px]:px-page-sm md:pt-8 lg:px-0 lg:pt-10">
        <h1 className="min-w-0 flex-[1_1_12rem] text-title wrap-break-word hyphens-auto lg:text-title-xl">{title}</h1>
        {action}
      </div>
    </>
  )
}

type ScreenProps = { viewer: Viewer; state: ProjectsState }
type Segment = {
  list: ReactNode
  /** The empty state has the one ink button of the screen, and «+» steps back (docs/02 §7.33) */
  ink?: boolean
  found?: { shown: number; more: boolean }
}
const SEGMENTS = { works: loadWorks, teams: loadTeams, hackathons: loadHackathons }

/** `/projects` and `/hackathons` (docs/02 §7.9): works, teams and hackathons of the school. */
export async function ProjectsScreen({ viewer, state }: ScreenProps) {
  const limited = !viewer.isStudentMember
  const { list, ink = false, found = null } = await SEGMENTS[state.seg]({ viewer, state })
  return (
    <FeedPage data-testid="projects-page">
      <ProjectsHeader action={<NewWork limited={limited} soft={ink} />} />
      {limited && (
        <div className="px-page pb-3 max-[359px]:px-page-sm lg:px-0 lg:pt-3">
          <SchoolCard declined={viewer.membershipDeclined} />
        </div>
      )}
      <ProjectsControls state={state} found={found}>
        {list}
      </ProjectsControls>
      <RefreshOnReturn />
    </FeedPage>
  )
}

/** Reviewed works of the school, or with «Мои» my own ones with their status, drafts included (P4-S8). */
async function loadWorks({ viewer, state }: ScreenProps): Promise<Segment> {
  const t = await getTranslations('projects')
  const { items, more } = await getWorksFeed(viewer, state, (await getLocale()) as Locale)
  const found = { shown: items.length, more }
  if (items.length === 0) {
    if (state.subject || state.chip === 'project' || state.chip === 'research') return { list: <NoWorksFound />, found }
    if (state.chip === 'mine') return { list: <NoWorksYet limited={!viewer.isStudentMember} />, ink: true, found }
    return {
      list: (
        <EmptyState art="rocket" title={t('allEmptyTitle')} body={t('allEmptyBody')} data-testid="projects-all-empty" />
      ),
      found,
    }
  }
  const mine = state.chip === 'mine'
  return {
    found,
    list: (
      <>
        <ul className={cn(GRID, mine && 'lg:hidden')}>
          {items.map((work) => (
            <WorkCard key={work.id} as="li" titleAs="h2" work={work} context={mine ? 'mine' : 'school'} />
          ))}
        </ul>
        {mine && <MyWorksTable works={items} />}
        <ShowMoreWorks shown={items.length} more={more} />
      </>
    ),
  }
}

/** «Мои» from 1200 px (docs/02 §7.9): what stands where, at a glance. Below that the cards say the same. */
function MyWorksTable({ works }: { works: WorkCardItem[] }) {
  const t = useTranslations('projects')
  const caption = useTranslations('home')('myWorks')
  return (
    <DataTable
      caption={caption}
      className="hidden lg:block"
      rows={works}
      rowKey={({ id }) => id}
      rowTestId="my-works-row"
      empty={null}
      columns={[
        {
          key: 'title',
          header: t('table.title'),
          rowHeader: true,
          className: 'min-w-65',
          cell: ({ href, title }) => (
            <TextLink href={href} className="wrap-anywhere">
              {title}
            </TextLink>
          ),
        },
        {
          key: 'type',
          header: t('table.type'),
          cell: ({ type }) => (type === 'project' ? t('type.project') : t('type.research')),
        },
        {
          key: 'status',
          header: t('table.status'),
          className: 'whitespace-nowrap',
          cell: ({ status }) =>
            status && <StatusPill kind="work_status" status={status} label={t(`status.${status}`)} />,
        },
        { key: 'updated', header: t('table.updated'), className: 'whitespace-nowrap', cell: ({ updated }) => updated },
      ]}
      data-testid="my-works-table"
    />
  )
}

/** Mine, recruiting or not, then those of my school that look for people (P4-S9). */
async function loadTeams({ viewer }: ScreenProps): Promise<Segment> {
  const limited = !viewer.isStudentMember
  const [t, tHome, { mine, open }, works] = await Promise.all([
    getTranslations('teams'),
    getTranslations('home'),
    getTeamsFeed(viewer),
    limited ? [] : getCallWorks(viewer),
  ])
  const none = mine.length + open.length === 0
  const groups = [
    { name: 'mine', title: t('mine'), teams: mine, empty: null },
    {
      name: 'open',
      title: tHome('teamCalls'),
      teams: open,
      empty: <EmptyState size="section" art="blocks" title={t('empty')} headingLevel="h3" />,
    },
  ]
  return {
    ink: none,
    list: (
      <>
        <OpenTeamCall limited={limited} works={works} empty={none} />
        {!none &&
          groups.map(
            ({ name, title, teams, empty }) =>
              (teams.length > 0 || empty) && (
                <section key={name} data-testid={`teams-${name}`}>
                  <SectionHeader title={title} />
                  {teams.length > 0 ? (
                    <ul className={GRID}>
                      {teams.map((team) => (
                        <TeamCallCard key={team.id} as="li" team={team} />
                      ))}
                    </ul>
                  ) : (
                    empty
                  )}
                </section>
              ),
          )}
      </>
    ),
  }
}

/** Those that take teams or run first (P4 §6). */
async function loadHackathons({ viewer }: ScreenProps): Promise<Segment> {
  const t = await getTranslations('hackathons')
  const hackathons = await getHackathonCards(viewer, (await getLocale()) as Locale)
  if (hackathons.length === 0)
    return { list: <EmptyState art="trophy" title={t('empty')} body={t('emptyBody')} data-testid="hackathons-empty" /> }
  return {
    list: (
      <ul className={GRID}>
        {hackathons.map((hackathon) => (
          <HackathonCard key={hackathon.id} as="li" titleAs="h2" hackathon={hackathon} />
        ))}
      </ul>
    ),
  }
}

/** The segments, the chips and the first cards in their final sizes. */
export function ProjectsLoading() {
  const cards = `mt-4 content-start ${GRID}`
  return (
    <FeedPage>
      {/* The place of «+»: without it the title takes one line and jumps to two when the page comes */}
      <ProjectsHeader action={<span aria-hidden="true" className="size-11 shrink-0 md:h-12" />} />
      <div className="px-page pt-1 max-[359px]:px-page-sm lg:hidden">
        <Skeleton variant="card" cardHeight={44} className="md:w-90" />
        <Skeleton variant="card" cardHeight={36} className="mt-3" />
        <Skeleton variant="card" count={4} cardHeight={176} className={cards} />
      </div>
      <div className="hidden pt-3 lg:block">
        <Skeleton variant="card" cardHeight={44} tone="white" className="w-90" />
        <Skeleton variant="card" cardHeight={80} tone="white" className="mt-3" />
        <Skeleton variant="card" count={6} cardHeight={176} tone="white" className={cards} />
      </div>
    </FeedPage>
  )
}
