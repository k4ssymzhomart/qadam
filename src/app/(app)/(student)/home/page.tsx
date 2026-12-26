import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PicturePage } from '@/components/shell/picture-page'
import { ActivityStrip } from '@/components/ui/activity-strip'
import { Button } from '@/components/ui/button'
import { SectionHeader } from '@/components/ui/section-header'
import { EventCard } from '@/components/volunteer/event-card'
import { brand } from '@/config/brand'
import { ConfirmSchoolButton, ConfirmSchoolCard } from '@/features/onboarding/components/confirm-school'
import { FinishProfileCard } from '@/features/onboarding/components/finish-profile-card'
import { HoursCard } from '@/features/profile/components/hours-card'
import { findEventSoon, hasCampaignGrant, pickHomePill } from '@/features/profile/home-pill'
import { getHoursSummary, getLiveScanTargets } from '@/features/profile/hours-queries'
import { FirstJoinCelebration } from '@/features/volunteer/components/first-join'
import { JoinButton } from '@/features/volunteer/components/join-button'
import { getHomeLists } from '@/features/volunteer/queries'
import { getWorkSteps } from '@/features/works/queries'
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
  reviseWork: 'pill.reviseTitle',
  continueDraft: 'pill.draftTitle',
  nextAction: 'pill.nextTitle',
} as const
const CTA = {
  scanner: 'cta.scanner',
  confirmSchool: 'cta.verifySchool',
  findAction: 'cta.find',
  eventQr: 'cta.qr',
  reviseWork: 'cta.revise',
  continueDraft: 'cta.draft',
  nextAction: 'cta.find',
} as const
const MY_ACTIONS = '/volunteer?seg=mine'

/** Student home (docs/02 §7.5): the one ink action, then this week, the hours and the next actions. */
export default async function HomePage() {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const locale = (await getLocale()) as Locale
  const now = new Date()
  const supabase = await createClient()
  const [t, tNav, own, lists, hours, scanTargets, steps] = await Promise.all([
    getTranslations('home'),
    getTranslations('nav'),
    supabase.from('profile_private').select('first_name').eq('user_id', viewer.id).maybeSingle(),
    getHomeLists(viewer, locale, now),
    getHoursSummary(viewer, now),
    getLiveScanTargets(viewer, locale, now),
    getWorkSteps(viewer),
  ])
  if (own.error) throw new Error(`home: ${own.error.code}`)

  const unconfirmed = !viewer.isStudentMember
  const pill = pickHomePill({
    liveGrantToday: hasCampaignGrant(viewer.liveGrants),
    scanTargets,
    eventSoon: findEventSoon(lists.registered, now),
    membershipUnconfirmed: unconfirmed,
    needsRevision: steps.needsRevision,
    draft: steps.draft,
    hasSignups: lists.hasSignups,
  })
  const inHero = pill.kind === 'confirmSchool'
  return (
    <PicturePage art={pill.art} supports={['ball', 'rocket']} title={tNav('home')} data-testid="student-home">
      <div className="flex flex-col gap-2">
        <p className="text-small text-muted">{formatOverline(now, locale)}</p>
        <p className="text-body-strong wrap-anywhere" data-testid="home-greeting">
          {t('greeting', { name: own.data?.first_name || viewer.displayName })}
        </p>
        <h1 className="text-title wrap-break-word" data-testid="home-title">
          {t(TITLE[pill.kind], { title: 'title' in pill ? pill.title : '' })}
        </h1>
        {inHero && !viewer.membershipDeclined && <p className="text-body text-muted">{t('verifyBody')}</p>}
      </div>
      <div data-testid="home-pill">
        {'href' in pill ? (
          <Button href={pill.href} block data-testid="home-cta">
            {t(CTA[pill.kind])}
          </Button>
        ) : (
          <ConfirmSchoolButton label={t(CTA[pill.kind])} />
        )}
      </div>
      {unconfirmed && (viewer.membershipDeclined || !inHero) && (
        <ConfirmSchoolCard declined={viewer.membershipDeclined} />
      )}
      <ActivityStrip
        days={lists.week.days}
        today={lists.week.today}
        title={t('week', { n: lists.week.count })}
        href={MY_ACTIONS}
      />
      <HoursCard hours={hours} hint data-testid="home-hours-card" />
      <FinishProfileCard />
      {lists.soon.length > 0 && (
        <section data-testid="home-soon">
          <SectionHeader title={t('soon')} action={{ href: MY_ACTIONS }} className="mt-2" />
          <ul>
            {lists.soon.map((item) => (
              <EventCard key={item.initiative.id} {...item} variant="compact" as="li" />
            ))}
          </ul>
        </section>
      )}
      {lists.forYou.length > 0 && (
        <section data-testid="home-for-you">
          <SectionHeader title={t('forYou')} className="mt-2" />
          <ul className="flex flex-col gap-3" data-surface="white">
            {lists.forYou.map((item) => (
              <li key={item.initiative.id}>
                <EventCard {...item} action={<JoinButton {...item} entry="home" />} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* A joined action leaves «Для тебя» with its button, so the moment lives here */}
      <FirstJoinCelebration />
    </PicturePage>
  )
}
