import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PicturePage } from '@/components/shell/picture-page'
import { Button } from '@/components/ui/button'
import { brand } from '@/config/brand'
import { ConfirmSchoolButton, ConfirmSchoolCard } from '@/features/onboarding/components/confirm-school'
import { FinishProfileCard } from '@/features/onboarding/components/finish-profile-card'
import { pickHomePill } from '@/features/profile/home-pill'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'
import { formatOverline } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('home')} · ${brand.name}` }
}

const TITLE = {
  scanner: 'title.scanner',
  confirmSchool: 'title.confirmSchool',
  findAction: 'title.findAction',
  eventQr: 'pill.soonTitle',
  nextAction: 'pill.nextTitle',
} as const
const CTA = {
  scanner: 'cta.scanner',
  confirmSchool: 'cta.verifySchool',
  findAction: 'cta.find',
  eventQr: 'cta.qr',
  nextAction: 'cta.find',
} as const

/** Student home (docs/02 §7.5). P2 owns the one ink action and the school card; P3 adds hours and events. */
export default async function HomePage() {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const supabase = await createClient()
  const [t, tNav, locale, own] = await Promise.all([
    getTranslations('home'),
    getTranslations('nav'),
    getLocale(),
    supabase.from('profile_private').select('first_name').eq('user_id', viewer.id).maybeSingle(),
  ])
  if (own.error) throw new Error(`home: ${own.error.code}`)

  const unconfirmed = !viewer.isStudentMember
  const pill = pickHomePill({ liveGrantToday: viewer.liveGrants.length > 0, membershipUnconfirmed: unconfirmed })
  const inHero = pill.kind === 'confirmSchool'
  return (
    <PicturePage art={pill.art} supports={['ball', 'rocket']} title={tNav('home')} data-testid="student-home">
      <div className="flex flex-col gap-2">
        <p className="text-small text-muted">{formatOverline(new Date(), locale as Locale)}</p>
        <p className="text-body-strong wrap-anywhere" data-testid="home-greeting">
          {t('greeting', { name: own.data?.first_name || viewer.displayName })}
        </p>
        <h1 className="text-title" data-testid="home-title">
          {t(TITLE[pill.kind], { title: 'title' in pill ? pill.title : '' })}
        </h1>
        {inHero && !viewer.membershipDeclined && <p className="text-body text-muted">{t('verifyBody')}</p>}
      </div>
      {'href' in pill ? (
        <Button href={pill.href} block data-testid="home-cta">
          {t(CTA[pill.kind])}
        </Button>
      ) : (
        <ConfirmSchoolButton label={t(CTA[pill.kind])} />
      )}
      {unconfirmed && (viewer.membershipDeclined || !inHero) && (
        <ConfirmSchoolCard declined={viewer.membershipDeclined} />
      )}
      <FinishProfileCard />
    </PicturePage>
  )
}
