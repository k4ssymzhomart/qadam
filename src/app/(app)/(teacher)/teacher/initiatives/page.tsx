import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { ScrollTo } from '@/components/shell/scroll-to'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { brand } from '@/config/brand'
import { EventsSegments } from '@/features/volunteer/components/events-segments'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import { NEW_INITIATIVE, TeacherInitiativesLists } from '@/features/volunteer/components/teacher-initiatives'
import { parsePast } from '@/features/volunteer/past-list'
import { getTeacherInitiatives } from '@/features/volunteer/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('events')} · ${brand.name}` }
}

/** /teacher/initiatives (docs/02 §7.34): own actions, the proposals of the students, past ones [F2.1, ROLE5]. */
export default async function TeacherInitiativesPage({ searchParams }: PageProps<'/teacher/initiatives'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />

  const locale = (await getLocale()) as Locale
  const { seg, n } = await searchParams
  const [lists, t, tNav] = await Promise.all([
    getTeacherInitiatives(viewer, locale, parsePast(n)),
    getTranslations('teacher.initiatives'),
    getTranslations('nav'),
  ])
  const nothing = lists.mine.length + lists.pending.length + lists.past.length === 0

  return (
    <div className="flex flex-1 flex-col lg:min-h-dvh lg:bg-mist" data-testid="teacher-initiatives">
      <AppHeader variant="root" title={tNav('events')} />
      <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm md:flex-row md:items-center md:justify-between lg:px-page-lg lg:pt-3">
        <EventsSegments value="initiatives" panelId="events" />
        {/* The empty page has the same button under its picture */}
        {!nothing && (
          <Button
            size="md"
            icon="plus"
            href={NEW_INITIATIVE}
            className="self-start"
            data-testid="teacher-initiatives-create"
          >
            {t('create')}
          </Button>
        )}
      </div>
      <div
        role="tabpanel"
        id="events"
        aria-labelledby="events-tab-initiatives"
        className="flex flex-1 flex-col px-page pb-6 max-[359px]:px-page-sm lg:px-page-lg lg:pt-6 lg:pb-10"
      >
        {nothing ? (
          <EmptyState
            art="megaphone"
            title={t('empty')}
            body={t('emptyBody')}
            action={{ children: t('create'), href: NEW_INITIATIVE }}
            className="flex-1"
            data-testid="teacher-initiatives-empty"
          />
        ) : (
          <TeacherInitiativesLists {...lists} />
        )}
      </div>
      {seg === 'pending' && <ScrollTo id="pending" />}
      <RefreshOnReturn />
    </div>
  )
}
