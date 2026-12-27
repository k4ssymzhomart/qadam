import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { PicturePage } from '@/components/shell/picture-page'
import { TeamCallCard } from '@/components/teams/team-call-card'
import { ActivityStrip } from '@/components/ui/activity-strip'
import { Button } from '@/components/ui/button'
import { SectionHeader } from '@/components/ui/section-header'
import { EventCard } from '@/components/volunteer/event-card'
import { WorkCard } from '@/components/works/work-card'
import { brand } from '@/config/brand'
import { getActiveCoupon, getScanCampaigns } from '@/features/launch/queries'
import { ConfirmSchoolButton, ConfirmSchoolCard } from '@/features/onboarding/components/confirm-school'
import { FinishProfileCard } from '@/features/onboarding/components/finish-profile-card'
import { HoursCard } from '@/features/profile/components/hours-card'
import { findEventSoon, pickHomePill, scansToday } from '@/features/profile/home-pill'
import { getHoursSummary, getLiveScanTargets } from '@/features/profile/hours-queries'
import { getTeamCallsForMe } from '@/features/teams/queries'
import { FirstJoinCelebration } from '@/features/volunteer/components/first-join'
import { JoinButton } from '@/features/volunteer/components/join-button'
import { getHomeLists } from '@/features/volunteer/queries'
import { getMyWorks, getWorkSteps } from '@/features/works/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'
import { formatOverline } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('home')} · ${brand.name}` }
}

const TITLE = {
  scanner: 'title.scanner',
  coupon: 'title.coupon',
  confirmSchool: 'title.confirmSchool',
  findAction: 'title.findAction',
  eventQr: 'pill.soonTitle',
  reviseWork: 'pill.reviseTitle',
  continueDraft: 'pill.draftTitle',
  nextAction: 'pill.nextTitle',
} as const
const CTA = {
  scanner: 'cta.scanner',
  coupon: 'cta.coupon',
  confirmSchool: 'cta.verifySchool',
  findAction: 'cta.find',
  eventQr: 'cta.qr',
  reviseWork: 'cta.revise',
  continueDraft: 'cta.draft',
  nextAction: 'cta.find',
} as const
const MY_ACTIONS = '/volunteer?seg=mine'
const TEAM_CALLS = '/projects?seg=teams'
const MY_WORKS = '/projects?seg=works&chip=mine'
/** Of «Ищут в команду» and of «Мои работы»; «Все ›» shows the rest */
const FEW = 2

/** Student home (docs/02 §7.5): the one ink action, then this week, the hours, the next actions, teams and works. */
export default async function HomePage() {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  const locale = (await getLocale()) as Locale
  const now = new Date()
  const supabase = await createClient()
  const [t, tNav, own, lists, hours, scanTargets, campaigns, activeCoupon, steps, teamCalls, myWorks] =
    await Promise.all([
      getTranslations('home'),
      getTranslations('nav'),
      supabase
        .from('profile_private')
        .select('first_name, signup_campaign_id, profiles!profile_private_user_id_fkey(interests)')
        .eq('user_id', viewer.id)
        .maybeSingle(),
      getHomeLists(viewer, locale, now),
      getHoursSummary(viewer, now),
      getLiveScanTargets(viewer, locale, now),
      getScanCampaigns(viewer),
      getActiveCoupon(viewer),
      getWorkSteps(viewer),
      getTeamCallsForMe(viewer, FEW),
      getMyWorks(viewer, locale, FEW),
    ])
  if (own.error) throw new Error(`home: ${own.error.code}`)

  const unconfirmed = !viewer.isStudentMember
  const pill = pickHomePill({
    liveCampaignGrant: scansToday(campaigns, now),
    scanTargets,
    activeCoupon,
    eventSoon: findEventSoon(lists.registered, now),
    membershipUnconfirmed: unconfirmed,
    needsRevision: steps.needsRevision,
    draft: steps.draft,
    hasSignups: lists.hasSignups,
  })
  const inHero = pill.kind === 'confirmSchool'
  return (
    <PicturePage art={pill.art} supports={['ball', 'rocket']} title={tNav('home')} data-testid="student-home">
      <div className="@container flex flex-col gap-2">
        <p className="text-small text-muted">{formatOverline(now, locale)}</p>
        <p className="text-body-strong wrap-anywhere" data-testid="home-greeting">
          {t('greeting', { name: own.data?.first_name || viewer.displayName })}
        </p>
        <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto" data-testid="home-title">
          {t(TITLE[pill.kind], { title: 'title' in pill ? pill.title : '' })}
        </h1>
        {inHero && !viewer.membershipDeclined && <p className="text-body text-muted">{t('verifyBody')}</p>}
      </div>
      {/* 14rem: only text at 200 % on a phone is that narrow. A long word on the button then needs all the room */}
      <div className="@container @max-[14rem]:[&>:is(a,button)]:px-3" data-testid="home-pill">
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
      <HoursCard hours={hours} works={steps.reviewed} hint data-testid="home-hours-card" />
      <FinishProfileCard
        fromLaunch={Boolean(own.data?.signup_campaign_id) && own.data?.profiles.interests.length === 0}
      />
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
      {teamCalls.length > 0 && (
        <section data-testid="home-team-calls">
          <SectionHeader title={t('teamCalls')} action={{ href: TEAM_CALLS }} className="mt-2" />
          <ul className="flex flex-col gap-3">
            {teamCalls.map((team) => (
              <TeamCallCard key={team.id} team={team} as="li" />
            ))}
          </ul>
        </section>
      )}
      {myWorks.length > 0 && (
        <section data-testid="home-my-works">
          <SectionHeader title={t('myWorks')} action={{ href: MY_WORKS }} className="mt-2" />
          <ul className="flex flex-col gap-3" data-surface="white">
            {myWorks.map((work) => (
              <WorkCard key={work.id} work={work} context="mine" as="li" />
            ))}
          </ul>
        </section>
      )}
      {/* A joined action leaves «Для тебя» with its button, so the moment lives here */}
      <FirstJoinCelebration />
    </PicturePage>
  )
}
