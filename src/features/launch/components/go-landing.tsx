import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { SplitLayout } from '@/components/shell/split-layout'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import { HeroBlock } from '@/components/ui/hero-block'
import { PartnerSeals } from '@/components/ui/partner-seals'
import { Tag } from '@/components/ui/tag'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import type { Locale } from '@/i18n/locales'
import { startLaunchGoogle } from '../go-actions'
import type { InAppStatus } from '../inapp'
import { takesSignUps, type CampaignState } from '../state'
import { textIn } from '../texts'
import { formatClock, formatOtherDay } from '../time'
import type { LandingCampaign } from '../types'
import type { AuthError } from './auth-notice'
import { GoForm } from './go-form'
import { GoHeader } from './go-header'

type GoLandingProps = {
  campaign: LandingCampaign
  state: Exclude<CampaignState, 'not_found'>
  now: Date
  agent: InAppStatus
  error: AuthError | null
  /** Somebody is signed in, and there is no form for them: in the place of «Уже есть аккаунт? Войти» */
  account?: ReactNode
  /** Above everything: the campaign is a test */
  ribbon?: ReactNode
}

/** What the poster and the big screen lead to (docs/04 §4.2, docs/02 §7.24): one page, one form, one action. */
export async function GoLanding({ campaign, state, now, agent, error, account, ribbon }: GoLandingProps) {
  const [t, locale] = await Promise.all([getTranslations('launch'), getLocale() as Promise<Locale>])
  const school = textIn(campaign.school, locale)
  const left = campaign.max_coupons === null ? 0 : campaign.max_coupons - campaign.issued_count
  const signUp = takesSignUps(state)
  const art: ArtName = state === 'issuing_ended' || state === 'stopped' ? 'hourglass' : 'gift'

  const words = (): { title: string; body: string; action?: ReactNode } => {
    switch (state) {
      case 'open':
        return { title: t('go.title'), body: t('go.body', { prize: textIn(campaign.prize, locale) }) }
      case 'not_started': {
        const time = formatClock(campaign.registration_starts_at)
        const date = formatOtherDay(campaign.registration_starts_at!, now)
        return {
          title: date ? t('go.notStartedTitleOn', { date, time }) : t('go.notStartedTitle', { time }),
          body: t('go.notStartedBody'),
        }
      }
      case 'paused':
        return { title: t('go.pausedTitle'), body: t('go.pausedBody') }
      case 'out_of_stock':
        return {
          title: t('go.outOfStockTitle'),
          body: t('go.outOfStockBody', { max: campaign.max_coupons ?? 0, brand: brand.name }),
          action: (
            <Button block href="/signup?role=student">
              {t('go.outOfStockCta')}
            </Button>
          ),
        }
      case 'issuing_ended':
      case 'stopped':
        return {
          title: t('go.endedTitle'),
          body: t('go.endedBody', { brand: brand.name }),
          action: (
            <Button block href="/">
              {t('go.endedCta', { brand: brand.name })}
            </Button>
          ),
        }
    }
  }
  const { title, body, action } = words()
  const head = (
    <div data-testid="go-state" data-state={state} className="@container flex flex-col items-start gap-3 *:max-w-full">
      {school && <Tag label={t('go.eyebrow', { school, brand: brand.name })} />}
      <h1 className="text-title wrap-break-word @max-[16rem]:hyphens-auto lg:text-title-xl">{title}</h1>
      <p className="text-body text-muted">{body}</p>
      {signUp && left > 0 && <Tag label={t('go.remaining', { n: left })} data-testid="go-remaining" />}
    </div>
  )

  return (
    <SplitLayout
      art={art}
      supports={art === 'gift' ? ['mug', 'cake'] : undefined}
      panel="half"
      belowTopBar
      hero={
        <div className="md:px-page md:pt-6">
          <HeroBlock
            art={art}
            size="compact"
            className="md:mx-auto md:max-w-column"
            header={<GoHeader className="md:hidden" />}
          />
        </div>
      }
    >
      <div data-testid="go-landing" className="flex flex-col gap-6">
        {ribbon}
        {signUp ? (
          <GoForm
            action={startLaunchGoogle.bind(null, campaign.slug)}
            slug={campaign.slug}
            made={now.toISOString()}
            school={school}
            agent={agent}
            error={error}
          >
            {head}
          </GoForm>
        ) : (
          <>
            {head}
            {action}
          </>
        )}
        {account ?? (
          <Button
            variant="ghost"
            block
            href={`/login?next=/go/${campaign.slug}`}
            prefetch={false}
            data-testid="go-have-account"
          >
            {t('go.haveAccount')}
          </Button>
        )}
        {signUp && (
          <section className="flex flex-col gap-4">
            <h2 className="text-heading">{t('go.howTitle')}</h2>
            <ol className="flex flex-col gap-3">
              <Step art="nametag">{t('go.how1')}</Step>
              <Step art="key">{t('go.how2')}</Step>
              <Step art="gift">{t('go.how3')}</Step>
            </ol>
          </section>
        )}
        {/* Names, not seals: those are pictures for a printed certificate, up to 1 MB each */}
        <PartnerSeals partners={campaign.partners.map((name) => ({ name: textIn(name, locale) }))} />
        {signUp && !account && (
          <Button variant="ghost" href="/signup?role=teacher" prefetch={false} className="-ml-4 self-start">
            {t('profile.teacher')}
          </Button>
        )}
      </div>
    </SplitLayout>
  )
}

const Step = ({ art, children }: { art: ArtName; children: ReactNode }) => (
  <li className="flex items-center gap-3">
    <Art name={art} size={40} />
    <span className="min-w-0 text-body">{children}</span>
  </li>
)
