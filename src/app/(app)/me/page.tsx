import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { InstallPrompt } from '@/components/pwa/install-prompt'
import { AppHeader } from '@/components/shell/app-header'
import { ViewerShell } from '@/components/shell/no-access-screen'
import { Art } from '@/components/ui/art'
import { ListRow } from '@/components/ui/list-row'
import { RepsPattern } from '@/components/ui/reps-pattern'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatTile } from '@/components/ui/stat-tile'
import { StatusPill } from '@/components/ui/status-pill'
import { SummaryCard } from '@/components/ui/summary-card'
import { Tag } from '@/components/ui/tag'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import type { Subject } from '@/config/subjects'
import { SignOutRow } from '@/features/auth/components/sign-out-rows'
import { AvatarPicker } from '@/features/profile/components/avatar-picker'
import { SheetRow } from '@/features/profile/components/sheet-row'
import { SkillsEditor } from '@/features/profile/components/skills-editor'
import { getMyProfile } from '@/features/profile/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'
import { formatGrade } from '@/lib/grade'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('profile')} · ${brand.name}` }
}

/** /me (docs/02 §7.14): the violet hero, then sections in one column, or in cards from 1200 px (§6.6). */
export default async function MePage() {
  const viewer = await requireOnboarded()
  const locale = (await getLocale()) as Locale
  const [me, t, tHome, tSettings, tCommon, tNav] = await Promise.all([
    getMyProfile(viewer, locale),
    getTranslations('profile'),
    getTranslations('home'),
    getTranslations('settings'),
    getTranslations('common'),
    getTranslations('nav'),
  ])
  const student = viewer.role === 'student'
  const teacher = viewer.role === 'teacher' || viewer.role === 'school_admin'
  const coordinator = viewer.liveGrants.length > 0

  const place = {
    student: [viewer.grade && formatGrade(viewer.grade, locale), me.school].filter(Boolean).join(' · '),
    teacher: [me.staffTitle || tCommon('role.teacher'), me.school].filter(Boolean).join(' · '),
    school_admin: [me.staffTitle || tCommon('role.school_admin'), me.school].filter(Boolean).join(' · '),
    committee: viewer.institution ?? tCommon('role.committee'),
    admin: t('admin', { brand: brand.name }),
  }[viewer.role]
  // Nobody has hours, works or certificates before P3–P5, so the numbers are honest zeros.
  const stats = [
    { label: t('actions'), value: 0 },
    { label: t('works'), value: 0 },
    { label: tHome('certificates'), value: 0 },
  ] as const

  const row = (art: ArtName) => ({ leading: <Art name={art} size={28} /> })
  const empty = (art: ArtName, text: string): ReactNode => (
    <ListRow {...row(art)} label={<span className="text-label text-muted">{text}</span>} />
  )

  return (
    <ViewerShell viewer={viewer}>
      <div className="lg:min-h-dvh lg:bg-mist lg:px-page-lg lg:py-12" data-testid="me">
        <div className="lg:mx-auto lg:grid lg:max-w-app lg:grid-cols-3 lg:gap-6">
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
            <div className="flex min-w-0 flex-1 flex-col gap-2 px-page pt-6 wrap-anywhere max-lg:mx-auto max-lg:max-w-column lg:p-0">
              <h1 className="text-title lg:text-title-xl">{viewer.displayName}</h1>
              <p className="text-body text-muted lg:text-white">{place}</p>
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
            </div>
            {student && (
              <div className="hidden shrink-0 gap-10 lg:flex">
                <StatTile onViolet value={0} label={`${tHome('hours.unit')} ${tHome('hours.label')}`} />
                {stats.map((s) => (
                  <StatTile key={s.label} onViolet {...s} />
                ))}
              </div>
            )}
          </section>

          <div className="px-page pb-10 max-lg:mx-auto max-lg:max-w-column lg:contents">
            {student && (
              <>
                <SummaryCard
                  value={0}
                  unit={tHome('hours.unit')}
                  label={tHome('hours.label')}
                  stats={[...stats]}
                  className="mt-6 lg:hidden"
                />
                <SettingsSection card title={tHome('hours.title')}>
                  {empty('stopwatch', tHome('hours.empty'))}
                </SettingsSection>
                <SettingsSection card title={tHome('myWorks')}>
                  {empty('lightbulb', tHome('worksEmpty'))}
                </SettingsSection>
                <SettingsSection card title={tHome('certificates')}>
                  {empty('rosette', (await getTranslations('certificates'))('empty'))}
                </SettingsSection>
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
              {coordinator && <ListRow {...row('pegboard')} label={tHome('scanner')} href="/scan" />}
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
    </ViewerShell>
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
