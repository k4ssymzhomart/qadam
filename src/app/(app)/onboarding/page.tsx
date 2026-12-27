import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { LegalDocument } from '@/components/legal/legal-document'
import { FocusedShell } from '@/components/shell/focused-shell'
import { brand } from '@/config/brand'
import { isCategory } from '@/config/categories'
import { hasToSetPassword } from '@/features/auth/first-password'
import { getActiveSchools } from '@/features/onboarding/queries'
import { OnboardingFlow } from '@/features/onboarding/components/onboarding-flow'
import { getTelegramOffer } from '@/features/telegram/queries'
import type { Locale } from '@/i18n/locales'
import { isSelfServiceRole, roleHome } from '@/lib/auth/routes'
import { requireViewer } from '@/lib/auth/viewer'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('auth'))('signUpTitle')} · ${brand.name}` }
}

export default async function OnboardingPage({ searchParams }: PageProps<'/onboarding'>) {
  const [{ role }, viewer, supabase, locale] = await Promise.all([
    searchParams,
    requireViewer(),
    createClient(),
    getLocale(),
  ])
  if (viewer.onboarded && viewer.role !== 'student') redirect(roleHome(viewer))

  const [schools, own, profile, setPassword, telegram] = await Promise.all([
    getActiveSchools(locale as Locale),
    supabase
      .from('profile_private')
      .select('first_name, last_name, pseudonym, author_display_default, signup_campaign_id')
      .eq('user_id', viewer.id)
      .maybeSingle(),
    supabase.from('profiles').select('interests, committee_visible').eq('id', viewer.id).maybeSingle(),
    hasToSetPassword(supabase),
    getTelegramOffer(viewer),
  ])
  const error = own.error ?? profile.error
  if (error) throw new Error(`onboarding profile: ${error.code}`)

  return (
    <FocusedShell header={null} inlineAction>
      <OnboardingFlow
        roleHint={isSelfServiceRole(role) ? role : undefined}
        schools={schools}
        prefill={{
          firstName: own.data?.first_name ?? '',
          lastName: own.data?.last_name ?? '',
          pseudonym: own.data?.pseudonym ?? '',
        }}
        saved={
          viewer.onboarded && viewer.grade !== null
            ? {
                grade: viewer.grade,
                schoolName: schools.find((s) => s.id === viewer.schoolId)?.name ?? '',
                verified: viewer.isStudentMember,
                interests: (profile.data?.interests ?? []).filter(isCategory),
                signature: own.data?.author_display_default ?? 'pseudonym',
                committees: profile.data?.committee_visible ?? false,
                launch: Boolean(own.data?.signup_campaign_id),
              }
            : null
        }
        setPassword={setPassword}
        offerTelegram={telegram?.linked === false}
        terms={<LegalDocument doc="terms" />}
        privacy={<LegalDocument doc="policy" />}
      />
    </FocusedShell>
  )
}
