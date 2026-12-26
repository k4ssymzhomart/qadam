import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { brand } from '@/config/brand'
import { HackathonBuilderScreen } from '@/features/hackathons/components/hackathon-builder-screen'
import { TeacherHackathonsList } from '@/features/hackathons/components/teacher-hackathons'
import { getTeacherHackathons } from '@/features/hackathons/queries'
import { NEW_HACKATHON } from '@/features/hackathons/view'
import { EventsSegments } from '@/features/volunteer/components/events-segments'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'

export async function generateMetadata({ searchParams }: PageProps<'/teacher/hackathons'>): Promise<Metadata> {
  const { new: isNew, edit } = await searchParams
  const t = await getTranslations('hackathons.builder')
  const list = (await getTranslations('nav'))('events')
  const title = edit !== undefined ? t('editTitle') : isNew !== undefined ? t('newTitle') : list
  return { title: `${title} · ${brand.name}` }
}

/** /teacher/hackathons (docs/02 §7.34): the hackathons of the school; `?new=1` and `?edit=<id>` open the builder [F3.3]. */
export default async function TeacherHackathonsPage({ searchParams }: PageProps<'/teacher/hackathons'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />

  const [{ new: isNew, edit }, locale] = await Promise.all([searchParams, getLocale() as Promise<Locale>])
  if (edit !== undefined || isNew !== undefined)
    return <HackathonBuilderScreen viewer={viewer} locale={locale} id={edit === undefined ? null : String(edit)} />

  const [hackathons, t, tNav] = await Promise.all([
    getTeacherHackathons(viewer, locale),
    getTranslations('hackathons'),
    getTranslations('nav'),
  ])
  const create = { children: t('create'), href: NEW_HACKATHON, 'data-testid': 'hb-new' }
  return (
    <div className="flex flex-1 flex-col lg:min-h-dvh lg:bg-mist" data-testid="teacher-hackathons">
      <AppHeader variant="root" title={tNav('events')} />
      <div className="flex flex-col gap-3 px-page pt-1 max-[359px]:px-page-sm md:flex-row md:items-center md:justify-between lg:px-page-lg lg:pt-3">
        <EventsSegments value="hackathons" panelId="events" />
        {/* The empty page has the same button under its picture */}
        {hackathons.length > 0 && <Button size="md" icon="plus" className="self-start" {...create} />}
      </div>
      <div
        role="tabpanel"
        id="events"
        aria-labelledby="events-tab-hackathons"
        className="flex flex-1 flex-col px-page pb-6 max-[359px]:px-page-sm lg:px-page-lg lg:pt-6 lg:pb-10"
      >
        {hackathons.length === 0 ? (
          <EmptyState
            art="trophy"
            title={t('teacherEmptyTitle')}
            body={t('teacherEmptyBody')}
            action={create}
            className="flex-1"
            data-testid="teacher-hackathons-empty"
          />
        ) : (
          <TeacherHackathonsList hackathons={hackathons} />
        )}
      </div>
      <RefreshOnReturn />
    </div>
  )
}
