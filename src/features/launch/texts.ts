// The words of a campaign in the reader's language, and a code as it is printed. Safe in the browser: the presenter screen
// changes its language without the server.
import type { Locale } from '@/i18n/locales'
import type { Json } from '@/lib/supabase/types'
import type { CampaignWindow } from './state'
import { formatClock, formatMoment, formatOtherDay } from './time'
import type { CouponStateName, CouponStateValues, Texts } from './types'

/** `prize_label` and `redeem_location` hold `{ ru, kk?, en? }` */
export function textsOf(value: Json | null | undefined): Texts {
  const words = value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const one = (locale: Locale) => {
    const text = words[locale]
    return typeof text === 'string' && text !== '' ? text : null
  }
  return { ru: one('ru') ?? '', kk: one('kk'), en: one('en') }
}

/** Russian stands in for a language that nobody has filled in. */
export const textIn = (texts: Texts, locale: Locale): string => texts[locale] ?? texts.ru

/** A `short_code` as it stands on the card: «K7MP42QX» → «K7MP-42QX». For what people type: `formatBackupCode`. */
export const printedCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4)}`

/** What the texts of a state name (docs/04 §4.5). `campaign: null` when there is none to speak of. */
export const stateValues = (
  state: CouponStateName,
  slug: string,
  campaign:
    (Pick<CampaignWindow, 'registration_starts_at' | 'redeem_ends_at' | 'max_coupons'> & { school: Texts }) | null,
  locale: Locale,
  email: string | null = null,
): CouponStateValues => {
  const opens = state === 'not_started' ? campaign?.registration_starts_at : null
  return {
    slug,
    school: campaign ? textIn(campaign.school, locale) : '',
    max: campaign?.max_coupons ?? null,
    time: formatClock(opens) || (state === 'ended' && formatMoment(campaign?.redeem_ends_at, new Date())) || null,
    date: (opens && formatOtherDay(opens, new Date())) || undefined,
    email: state === 'confirm' ? email : null,
  }
}
