// The coupon in the chat (P7 §5.7, docs/04 §4.5): the same QR as on /me/coupon, for a phone that has no network at the counter.
import 'server-only'
import { InputFile, type Api } from 'grammy'
import type { Translators } from '@/features/notifications/translators'
import { couponViewState } from '@/features/launch/state'
import { printedCode, textIn, textsOf } from '@/features/launch/texts'
import { formatShortDateTime } from '@/lib/dates'
import { renderQrPng } from '@/lib/qr'
import { getSiteUrl } from '@/lib/site-url'
import { appLink, captionText, keyboard, sendText, type Db } from './send'

const CAMPAIGN =
  'slug, prize_label, redeem_location, status, registration_starts_at, registration_ends_at, redeem_ends_at, issuance_paused, max_coupons, issued_count'

/** One coupon for each campaign: more than anybody has */
const NEWEST = 20

function unread(error: { code: string }): Error {
  console.error({ scope: 'telegram.coupon', code: error.code })
  return new Error('telegram: coupon')
}

async function read(db: Db, userId: string, by: { campaignId: string } | { slug: string } | { token: string }) {
  const own = db
    .from('coupons')
    .select(`token, short_code, status, is_test, redeemed_at, campaigns!inner(${CAMPAIGN})`)
    .eq('user_id', userId)
  if ('token' in by) {
    // A filter stands in the address of the question, and addresses are logged: the token is compared here
    const { data, error } = await own.order('issued_at', { ascending: false }).limit(NEWEST)
    if (error) throw unread(error)
    return data.find((coupon) => coupon.token === by.token) ?? null
  }
  const one = 'slug' in by ? own.eq('campaigns.slug', by.slug) : own.eq('campaign_id', by.campaignId)
  const { data, error } = await one.maybeSingle()
  if (error) throw unread(error)
  return data
}
export type CouponDetails = NonNullable<Awaited<ReturnType<typeof read>>>

/** The person's own coupon of one campaign; null when there is none. Throws when the database does not answer. */
export const loadCoupon: (...args: Parameters<typeof read>) => Promise<CouponDetails | null> = read

/**
 * A photo while the coupon can be used, else the reason in words. The answer says what the person has got. It throws like every
 * send: wrap it in `attempt`.
 */
export async function sendCouponPhoto(
  api: Api,
  chatId: number,
  coupon: CouponDetails,
  words: Pick<Translators, 'locale' | 'telegram' | 'notifications'>,
  now = new Date(),
): Promise<'active' | 'redeemed' | 'void'> {
  const { telegram, locale } = words
  const campaign = coupon.campaigns
  const state = couponViewState(coupon, campaign, now)
  if (state === 'redeemed') {
    const time = coupon.redeemed_at ? formatShortDateTime(coupon.redeemed_at, locale) : ''
    await sendText(api, chatId, telegram('coupon.redeemed', { time }))
    return 'redeemed'
  }
  // A campaign that is closed gives nothing any more, whatever its last hour was.
  if (state !== 'active' || campaign.status !== 'live') {
    await sendText(api, chatId, telegram('coupon.void'))
    return 'void'
  }
  const place = textIn(textsOf(campaign.redeem_location), locale)
  const prize = textIn(textsOf(campaign.prize_label), locale) || words.notifications('coupon_issued.title')
  const lines = telegram('coupon.caption', { prize, code: printedCode(coupon.short_code), place }).split('\n')
  if (!place) lines.pop() // «Где:» without a place
  if (coupon.is_test) lines.unshift(telegram('coupon.test'))
  const qr = await renderQrPng(`${getSiteUrl()}/coupon/${coupon.token}`, 512, 2)
  await api.sendPhoto(chatId, new InputFile(qr, 'coupon.png'), {
    caption: captionText(lines.join('\n')),
    protect_content: true,
    ...keyboard([{ text: telegram('coupon.open'), url: appLink(`/me/coupon?c=${campaign.slug}`, 'coupon.issued') }]),
  })
  return 'active'
}
