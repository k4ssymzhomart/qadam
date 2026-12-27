import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Art } from '@/components/ui/art'
import { Button } from '@/components/ui/button'
import type { ArtName } from '@/config/art'
import { brand } from '@/config/brand'
import type { CouponStateName, CouponStateValues } from '@/features/launch/types'
import { ReloadButton } from './reload-button'
import { SignOutButton } from './sign-out-button'

type CouponStateViewProps = {
  state: CouponStateName
  values: CouponStateValues
  /** `h1` on a page of its own, `h2` under the title of a page */
  headingLevel?: 'h1' | 'h2'
  /** In place of the art: a used coupon keeps its card */
  picture?: ReactNode
  /** `redeemed` on another day, «28.12»: «сегодня» would be wrong */
  usedOn?: string
}
type Look = { art: ArtName; title: string; body?: string; action?: ReactNode }

/** docs/04 §4.5: `party` for a used coupon, `hourglass` for what time decides, `lock` for a refusal. */
function useLook(state: CouponStateName, values: CouponStateValues, usedOn?: string): Look {
  const { slug, school, max, time, date, email } = values
  const t = useTranslations('launch.coupon')
  const go = useTranslations('launch.go')
  const all = useTranslations()
  const actions = (
    <Button variant="white" block href="/volunteer">
      {t('usedCta')}
    </Button>
  )
  const signOut = <SignOutButton slug={slug}>{all('settings.signOut')}</SignOutButton>

  switch (state) {
    case 'redeemed':
      return {
        art: 'party',
        title: t('usedTitle'),
        body: !time ? undefined : usedOn ? t('usedBodyOn', { date: usedOn, time }) : t('usedBody', { time }),
        action: actions,
      }
    case 'ended':
      return {
        art: 'hourglass',
        title: t('endedTitle'),
        body: t('endedBody', { time: time ?? '', brand: brand.name }),
        action: actions,
      }
    case 'void':
      return { art: 'lock', title: t('voidTitle'), body: t('voidBody') }
    case 'not_started':
      return {
        art: 'hourglass',
        title: date ? go('notStartedTitleOn', { date, time: time ?? '' }) : go('notStartedTitle', { time: time ?? '' }),
        body: date ? t('notStartedBodyOn') : t('notStartedBody'),
      }
    case 'out_of_stock':
      return {
        art: 'hourglass',
        title: go('outOfStockTitle'),
        body: t('outOfStockBody', { max: max ?? 0, brand: brand.name }),
        action: actions,
      }
    case 'paused':
      return { art: 'hourglass', title: go('pausedTitle'), body: go('pausedBody'), action: <ReloadButton /> }
    case 'issuing_ended':
      return {
        art: 'hourglass',
        title: go('endedTitle'),
        body: go('endedBody', { brand: brand.name }),
        action: (
          <Button variant="white" block href="/">
            {go('endedCta', { brand: brand.name })}
          </Button>
        ),
      }
    case 'not_found':
      return {
        art: 'lock',
        title: go('notFoundTitle'),
        body: go('notFoundBody'),
        action: (
          <Button variant="ghost" tone="onViolet" href="/">
            {go('home')}
          </Button>
        ),
      }
    case 'not_eligible':
      return {
        art: 'lock',
        title: t('notEligibleTitle', { school }),
        body: t('notEligibleBody'),
        action: (
          <Button variant="ghost" tone="onViolet" href="/me/settings">
            {t('notEligibleCta')}
          </Button>
        ),
      }
    case 'duplicate':
      return { art: 'lock', title: t('duplicateTitle'), body: t('duplicateBody'), action: signOut }
    case 'blocked':
      return { art: 'lock', title: t('blockedTitle'), body: t('blockedBody'), action: signOut }
    case 'confirm':
      return {
        art: 'lock',
        title: t('confirmTitle'),
        body: t('confirmBody', { email: email ?? '' }),
        action: (
          <Button variant="white" block href={`/login?next=/go/${slug}`}>
            {t('confirmCta')}
          </Button>
        ),
      }
    case 'telegram':
      return {
        art: 'lock',
        title: t('telegramTitle'),
        body: t('telegramBody'),
        action: (
          <Button variant="white" block href="/me/settings?section=notifications">
            {t('telegramCta')}
          </Button>
        ),
      }
    case 'rate':
      return { art: 'hourglass', title: t('rateTitle'), body: t('rateBody'), action: <ReloadButton /> }
    // The coupon is there or on its way (a campaign that was opened again in this moment): the page has to be read anew
    case 'active':
    case 'issuing':
      return { art: 'hourglass', title: go('claiming'), action: <ReloadButton /> }
  }
}

/** Why there is no coupon to show, or what became of it, in words with the next step (docs/04 §4.5). White on violet. */
export function CouponStateView({
  state,
  values,
  headingLevel: Heading = 'h1',
  picture,
  usedOn,
}: CouponStateViewProps) {
  const { art, title, body, action } = useLook(state, values, usedOn)
  return (
    <div
      data-testid="coupon-state"
      data-state={state}
      className="@container my-auto flex w-full flex-col items-center gap-6 text-center"
    >
      {picture ?? <Art name={art} size={212} priority />}
      <div className="flex w-full flex-col gap-3">
        <Heading className="text-title-l wrap-break-word @max-[20rem]:text-title @max-[15rem]:text-heading @max-[9.25rem]:hyphens-auto">
          {title}
        </Heading>
        {body && <p className="text-body wrap-break-word">{body}</p>}
      </div>
      {/* very large text: the frame of the button gives way to its words */}
      {action && (
        <div className="flex w-full flex-col items-center @max-[13rem]:*:px-3 @max-[13rem]:*:hyphens-auto">
          {action}
        </div>
      )}
    </div>
  )
}
