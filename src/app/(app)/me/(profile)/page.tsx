import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense, type ReactNode } from 'react'
import { ShareCard } from '@/components/profile/share-card'
import { InstallPrompt } from '@/components/pwa/install-prompt'
import { AppHeader } from '@/components/shell/app-header'
import { Art } from '@/components/ui/art'
import { ListRow } from '@/components/ui/list-row'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { Skeleton } from '@/components/ui/skeleton'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatTile } from '@/components/ui/stat-tile'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { WorkCard } from '@/components/works/work-card'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import type { Subject } from '@/config/subjects'
import { SignOutRow } from '@/features/auth/components/sign-out-rows'
import { coordinatorLines } from '@/features/launch/components/coordinator-lines'
import { AvatarPicker } from '@/features/profile/components/avatar-picker'
import { CommitteeRows } from '@/features/profile/components/committee-rows'
import { CommitteePreview, ProfileViews } from '@/features/profile/components/committee-sheets'
import { HoursCard } from '@/features/profile/components/hours-card'
import { HoursList } from '@/features/profile/components/hours-list'
import { MedalsLoading, MedalsSection } from '@/features/profile/components/medals-section'
import { PortfolioDownload } from '@/features/profile/components/portfolio-download'
import { SheetRow } from '@/features/profile/components/sheet-row'
import { SkillsEditor } from '@/features/profile/components/skills-editor'
import { getHoursHistory, getHoursSummary } from '@/features/profile/hours-queries'
import { hasCommittee, ME_SHEETS } from '@/features/profile/me-sheets'
import { getMyProfile } from '@/features/profile/queries'
import { shareWords } from '@/features/profile/share-words'
import { first, oneOf } from '@/features/works/feed-state'
import { getMyWorks, getWorkSteps } from '@/features/works/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'
import { formatNumber } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('profile')} · ${brand.name}` }
}

/** The last actions and works on the page; «Все ›» shows the rest */
const LAST = 5
const WORKS = 3

/** /me (docs/02 §7.14): the violet hero, then sections in one column, or in cards from 1200 px (§6.6). */
export default async function MePage({ searchParams }: PageProps<'/me'>) {
  const viewer = await requireOnboarded()
  const locale = (await getLocale()) as Locale
  const student = viewer.role === 'student'
  const [{ hours: view, sheet: asked }, me, hours, history, reviewed, works, t, tHome, tSettings, tCommon, tNav] =
    await Promise.all([
      searchParams,
      getMyProfile(viewer, locale),
      student ? getHoursSummary(viewer) : null,
      student ? getHoursHistory(viewer, locale) : [],
      student ? getWorkSteps(viewer).then((steps) => steps.reviewed) : 0,
      student ? getMyWorks(viewer, locale, WORKS) : [],
      getTranslations('profile'),
      getTranslations('home'),
      getTranslations('settings'),
      getTranslations('common'),
      getTranslations('nav'),
    ])
  const card =
    hours && (await shareWords({ firstName: me.firstName, school: me.school, hours, works: reviewed }, locale))
  const teacher = viewer.role === 'teacher' || viewer.role === 'school_admin'
  const coordinator = student && viewer.liveGrants.length > 0
  const allHours = view === 'all' || history.length <= LAST
  // The address may be typed by anybody, so the sheets are decided here and not only by the rows.
  const senior = student && hasCommittee(viewer.grade)
  const sheet = (senior && oneOf(ME_SHEETS, first(asked))) || null

  const place = {
    student: [viewer.grade && formatGrade(viewer.grade, locale), me.school].filter(Boolean).join(' · '),
    teacher: [me.staffTitle || tCommon('role.teacher'), me.school].filter(Boolean).join(' · '),
    school_admin: [me.staffTitle || tCommon('role.school_admin'), me.school].filter(Boolean).join(' · '),
    committee: viewer.institution ?? tCommon('role.committee'),
    admin: t('admin', { brand: brand.name }),
  }[viewer.role]

  const row = (art: ArtName) => ({ leading: <Art name={art} size={28} /> })
  const empty = (art: ArtName, text: string): ReactNode => (
    <ListRow {...row(art)} label={<span className="text-label text-muted">{text}</span>} />
  )

  return (
    <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12" data-testid="me">
      <div className="lg:mx-auto lg:grid lg:max-w-app lg:grid-flow-row-dense lg:grid-cols-3 lg:gap-6">
        <section
          className="lg:relative lg:isolate lg:col-span-3 lg:flex lg:min-h-68 lg:items-center lg:gap-8 lg:overflow-hidden lg:rounded-card lg:bg-violet lg:p-8 lg:text-white"
          data-testid="me-hero"
        >
          <RepsPattern scale="lg" quiet="start" className="hidden lg:block" />
          <div
            data-surface="violet"
            className="relative isolate overflow-clip bg-violet pb-8 lg:overflow-visible lg:pb-0"
          >
            <RepsPattern scale="md" className="lg:hidden" />
            <AppHeader
              variant="root"
              tone="violet"
              title={tNav('profile')}
              hideTitle
              settings={{ href: '/me/settings', label: tSettings('title') }}
            />
            <div className="flex justify-center pt-4 md:pt-8 lg:pt-0">
              <AvatarPicker name={viewer.displayName} preset={viewer.avatarPreset} />
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2 px-page pt-6 max-lg:mx-auto max-lg:max-w-column lg:p-0">
            <h1 className="text-title wrap-anywhere lg:text-title-xl">{viewer.displayName}</h1>
            <p className="text-body wrap-anywhere text-muted lg:text-white">{place}</p>
            {(coordinator || teacher) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {coordinator && <Tag label={t('coordinator')} data-testid="me-coordinator" />}
                {teacher && viewer.teacherStatus !== 'none' && (
                  <StatusPill
                    kind="teacher_status"
                    status={viewer.teacherStatus}
                    label={(await getTranslations('teacher.status'))(viewer.teacherStatus)}
                  />
                )}
              </div>
            )}
            {hours && (
              <>
                <HoursCard hours={hours} works={reviewed} className="mt-4 lg:hidden" />
                {/* On violet the one action of a screen is white (docs/02 §1.2) */}
                <PortfolioDownload className="mt-2 lg:w-fit lg:bg-white lg:text-ink lg:[--focus:var(--color-white)] lg:hover:bg-lilac lg:active:bg-lilac" />
              </>
            )}
          </div>
          {hours && (
            <div className="hidden shrink-0 gap-10 lg:flex">
              <StatTile
                onViolet
                value={formatNumber(hours.schoolYear, locale)}
                label={`${tHome('hours.unit')} ${tHome('hours.label')}`}
              />
              <StatTile onViolet value={hours.actions} label={t('actions')} />
              <StatTile onViolet value={reviewed} label={t('works')} />
              <StatTile onViolet value={hours.certificates} label={tHome('certificates')} />
            </div>
          )}
        </section>

        <div className="px-page pb-10 max-lg:mx-auto max-lg:max-w-column lg:contents">
          {hours && (
            <>
              <SettingsSection
                card
                title={tHome('hours.title')}
                action={allHours ? undefined : { href: '/me?hours=all#hours' }}
                id="hours"
                className="scroll-mt-14"
              >
                {history.length === 0 ? (
                  empty('stopwatch', tHome('hours.empty'))
                ) : (
                  <>
                    <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-2 text-label text-muted">
                      <span>
                        {tHome('hours.schoolYear')}{' '}
                        <span className="text-body-strong text-ink tabular-nums">
                          {formatNumber(hours.schoolYear, locale)} {tHome('hours.unit')}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        {tHome('hours.lifetime', { hours: formatNumber(hours.lifetime, locale) })}
                      </span>
                    </p>
                    <HoursList rows={allHours ? history : history.slice(0, LAST)} />
                  </>
                )}
              </SettingsSection>
              <SettingsSection
                card
                title={tHome('myWorks')}
                action={works.length > 0 ? { href: '/projects?seg=works&chip=mine' } : undefined}
                data-testid="me-works"
              >
                {works.length === 0 ? (
                  empty('lightbulb', tHome('worksEmpty'))
                ) : (
                  <ul className="flex flex-col gap-3" data-surface="white">
                    {works.map((work) => (
                      <WorkCard key={work.id} work={work} context="mine" as="li" />
                    ))}
                  </ul>
                )}
              </SettingsSection>
              {card && (
                <Suspense fallback={<MedalsLoading />}>
                  <MedalsSection viewer={viewer} words={card} />
                </Suspense>
              )}
              <SettingsSection card title={t('skills')} data-testid="me-skills">
                <SkillsEditor skills={me.skills} />
              </SettingsSection>
            </>
          )}
          {teacher && me.subjects.length > 0 && (
            <SettingsSection card title={tSettings('subjects')}>
              <div className="flex flex-wrap gap-2">
                {me.subjects.map((s) => (
                  <Tag key={s} label={tCommon(`subjects.${s as Subject}`)} />
                ))}
              </div>
            </SettingsSection>
          )}
          <div className="mt-6 lg:col-span-2 lg:mt-0 lg:rounded-card lg:bg-white lg:p-6" data-testid="me-rows">
            {hours && (
              <ListRow
                {...row('rosette')}
                label={tHome('certificatesCount', { n: hours.certificates })}
                href="/me/certificates"
                data-testid="me-certificates-row"
              />
            )}
            {coordinator && (
              <ListRow
                {...row('pegboard')}
                label={tHome('scanner')}
                sublabel={await coordinatorLines(viewer, locale)}
                href="/scan"
                data-testid="me-scanner-row"
              />
            )}
            {card && <ShareCard words={card} />}
            {senior && (
              <CommitteeRows sheet={sheet}>
                {sheet && (
                  <Suspense fallback={<Skeleton variant="row" count={4} />}>
                    {sheet === 'committee-preview' ? (
                      <CommitteePreview
                        viewer={viewer}
                        visible={me.committeeVisible && viewer.isStudentMember}
                        locale={locale}
                      />
                    ) : (
                      <ProfileViews locale={locale} />
                    )}
                  </Suspense>
                )}
              </CommitteeRows>
            )}
            {viewer.isSchoolAdmin && (
              <ListRow {...row('gradcap')} label={tNav('school')} href="/teacher/school" data-testid="me-school" />
            )}
            {viewer.role === 'committee' && <DataRules label={t('dataRules')} />}
            <div data-testid="me-install">
              <InstallPrompt variant="row" />
            </div>
            <ListRow {...row('gear')} label={tSettings('title')} href="/me/settings" data-testid="me-settings" />
            <SignOutRow />
          </div>
        </div>
      </div>
    </div>
  )
}

/** The three facts every committee member accepted during onboarding (docs/01 §8.4). */
async function DataRules({ label }: { label: string }) {
  const t = await getTranslations('onboarding.committee')
  return (
    <SheetRow art="scales" label={label}>
      <ul className="flex list-disc flex-col gap-3 pl-5 text-body">
        <li>{t('fact1')}</li>
        <li>{t('fact2')}</li>
        <li>{t('fact3')}</li>
      </ul>
    </SheetRow>
  )
}
