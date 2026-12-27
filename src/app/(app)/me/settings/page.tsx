import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { LanguageSwitcher } from '@/components/shell/language-switcher'
import { ScrollTo } from '@/components/shell/scroll-to'
import { SettingsSection } from '@/components/ui/settings-section'
import { brand } from '@/config/brand'
import { maskEmail } from '@/features/auth/email'
import { DataSection } from '@/features/privacy/components/data-section'
import { PrivacySection } from '@/features/privacy/components/privacy-section'
import { AccountSection } from '@/features/profile/components/account-section'
import { getMyProfile } from '@/features/profile/queries'
import { InboxShell } from '@/features/reviews/components/inbox-shell'
import { NotificationSettings } from '@/features/telegram/components/notification-settings'
import type { Locale } from '@/i18n/locales'
import { requireViewer } from '@/lib/auth/viewer'
import { toAlmatyLocal } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('settings'))('title')} · ${brand.name}` }
}

/**
 * /me/settings (docs/02 §7.31). `requireViewer` only: a password reset or a language change may come before
 * onboarding, and then the profile rows are not there yet.
 */
export default async function SettingsPage({ searchParams }: PageProps<'/me/settings'>) {
  const viewer = await requireViewer()
  const { section } = await searchParams
  const locale = (await getLocale()) as Locale
  const [t, me, email] = await Promise.all([
    getTranslations('settings'),
    getMyProfile(viewer, locale),
    // From the session, never from profile_private (P2-S18)
    createClient()
      .then((supabase) => supabase.auth.getClaims())
      .then(({ data }) => data?.claims.email),
  ])
  const student = viewer.onboarded && viewer.role === 'student'
  const teacher = viewer.role === 'teacher' || viewer.role === 'school_admin'
  const place = [me.school, viewer.grade && formatGrade(viewer.grade, locale)].filter(Boolean).join(', ')

  return (
    <InboxShell viewer={viewer}>
      <div className="lg:min-h-dvh lg:bg-mist" data-testid="settings">
        <div className="mx-auto max-w-reading">
          <AppHeader variant="pushed" onMist title={t('title')} back={viewer.onboarded ? '/me' : '/onboarding'} />
          <div className="flex flex-col px-page pb-10 *:scroll-mt-20 lg:gap-6 lg:pt-4">
            <AccountSection
              kind={student ? 'student' : teacher ? 'teacher' : 'other'}
              onboarded={viewer.onboarded}
              displayName={viewer.displayName}
              name={{ firstName: me.firstName, lastName: me.lastName, patronymic: me.patronymic }}
              staffTitle={me.staffTitle}
              subjects={me.subjects}
              committeeVisible={student && me.committeeVisible}
              email={email ? maskEmail(email) : null}
              place={place || null}
              passwordOpen={section === 'password'}
            />
            <SettingsSection card title={t('language')}>
              <LanguageSwitcher variant="inline" fullNames />
            </SettingsSection>
            {student && (
              <PrivacySection
                displayName={viewer.displayName}
                signature={me.signature}
                pseudonym={me.pseudonym}
                grade={viewer.grade}
                committeeVisible={me.committeeVisible}
                consentDate={me.consentDate}
              />
            )}
            <NotificationSettings viewer={viewer} />
            <DataSection
              today={toAlmatyLocal(new Date()).slice(0, 10)}
              student={student}
              canDelete={viewer.role !== 'admin'}
            />
          </div>
        </div>
      </div>
      {(section === 'privacy' || section === 'account' || section === 'notifications') && <ScrollTo id={section} />}
    </InboxShell>
  )
}
