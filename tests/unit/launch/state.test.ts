import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  couponViewState,
  deriveCampaignState,
  refusalState,
  takesSignUps,
  type CampaignState,
  type CampaignWindow,
  type CouponView,
} from '@/features/launch/state'

const NOW = new Date('2026-12-28T06:00:00Z') // 11:00 in Almaty
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString()

const campaign = (over: Partial<CampaignWindow> = {}): CampaignWindow => ({
  status: 'live',
  registration_starts_at: at(-60),
  registration_ends_at: at(60),
  redeem_ends_at: at(180),
  issuance_paused: false,
  max_coupons: 300,
  issued_count: 12,
  ...over,
})

describe('deriveCampaignState (docs/04 §5.1)', () => {
  it.each<[string, Partial<CampaignWindow> | null, CampaignState]>([
    ['no row', null, 'not_found'],
    ['a draft', { status: 'draft' }, 'not_found'],
    ['stopped', { status: 'closed' }, 'stopped'],
    ['before the first minute', { registration_starts_at: at(1) }, 'not_started'],
    ['after the last minute', { registration_ends_at: at(-1) }, 'issuing_ended'],
    ['paused', { issuance_paused: true }, 'paused'],
    ['no coupons left', { issued_count: 300 }, 'out_of_stock'],
    ['open', {}, 'open'],
  ])('%s', (_, over, state) => expect(deriveCampaignState(over && campaign(over), NOW)).toBe(state))

  it('keeps the order when several are true at once', () => {
    // Everything that can be wrong is wrong; taking away the first reason shows the next one
    const all: CampaignWindow = {
      status: 'draft',
      registration_starts_at: at(1),
      registration_ends_at: at(-1),
      redeem_ends_at: at(-1),
      issuance_paused: true,
      max_coupons: 5,
      issued_count: 5,
    }
    const steps: [Partial<CampaignWindow>, CampaignState][] = [
      [{}, 'not_found'],
      [{ status: 'closed' }, 'stopped'],
      [{ status: 'live' }, 'not_started'],
      [{ registration_starts_at: at(-60) }, 'issuing_ended'],
      [{ registration_ends_at: at(60) }, 'paused'],
      [{ issuance_paused: false }, 'out_of_stock'],
      [{ issued_count: 4 }, 'open'],
    ]
    let now = all
    for (const [fixed, state] of steps) {
      now = { ...now, ...fixed }
      expect(deriveCampaignState(now, NOW)).toBe(state)
    }
  })

  it('opens at the first second and ends at the last one', () => {
    expect(deriveCampaignState(campaign({ registration_starts_at: at(0) }), NOW)).toBe('open')
    expect(deriveCampaignState(campaign({ registration_ends_at: at(0) }), NOW)).toBe('issuing_ended')
  })

  it('takes a missing time or stock for «no limit», as the database does', () => {
    const free = campaign({ registration_starts_at: null, registration_ends_at: null, max_coupons: null })
    expect(deriveCampaignState(free, NOW)).toBe('open')
  })

  it('reads the timestamps of PostgREST', () => {
    // JavaScript drops the microseconds: open one of them early, and the database still says no
    expect(deriveCampaignState(campaign({ registration_starts_at: '2026-12-28T06:00:00.000001+00:00' }), NOW)).toBe(
      'open',
    )
    expect(deriveCampaignState(campaign({ registration_starts_at: '2026-12-28T06:00:01.5+00:00' }), NOW)).toBe(
      'not_started',
    )
    expect(deriveCampaignState(campaign({ registration_ends_at: '2026-12-28T11:00:00+05:00' }), NOW)).toBe(
      'issuing_ended',
    )
  })
})

it('the form of /go is there while a coupon may still come: now, at the start or after a pause (docs/04 §4.2)', () => {
  const states: CampaignState[] = [
    'open',
    'not_started',
    'paused',
    'out_of_stock',
    'issuing_ended',
    'stopped',
    'not_found',
  ]
  expect(states.filter(takesSignUps)).toEqual(['open', 'not_started', 'paused'])
})

describe('couponViewState (prompt P6 §5.9)', () => {
  it.each<[string, 'active' | 'redeemed' | 'void', Partial<CampaignWindow>, CouponView]>([
    ['active', 'active', {}, 'active'],
    ['redeemed', 'redeemed', {}, 'redeemed'],
    ['redeemed, after the end', 'redeemed', { redeem_ends_at: at(-1) }, 'redeemed'],
    ['void', 'void', {}, 'void'],
    ['void, after the end', 'void', { redeem_ends_at: at(-1) }, 'void'],
    ['too late', 'active', { redeem_ends_at: at(-1) }, 'ended'],
    ['at the last second', 'active', { redeem_ends_at: at(0) }, 'ended'],
    ['without an end', 'active', { redeem_ends_at: null }, 'active'],
    // Issued coupons stay good whatever happens to the issuing (docs/02 §5.7.10)
    ['while the issuing is paused', 'active', { issuance_paused: true }, 'active'],
    ['after the issuing has ended', 'active', { registration_ends_at: at(-1) }, 'active'],
    ['when no coupons are left', 'active', { issued_count: 300 }, 'active'],
    // The card has no word for a stop: the campaign may be opened again, and until then the scanner says so
    ['while the campaign is stopped', 'active', { status: 'closed' }, 'active'],
  ])('a coupon: %s', (_, status, over, view) => expect(couponViewState({ status }, campaign(over), NOW)).toBe(view))

  it('keeps the coupon when the campaign cannot be read', () => {
    expect(couponViewState({ status: 'active' }, null, NOW)).toBe('active')
    expect(couponViewState({ status: 'redeemed' }, null, NOW)).toBe('redeemed')
  })

  it.each<[string, Partial<CampaignWindow> | null, CouponView]>([
    ['not started', { registration_starts_at: at(5) }, 'not_started'],
    ['open: the coupon is being made', {}, 'issuing'],
    ['no coupons left', { issued_count: 300 }, 'out_of_stock'],
    ['paused', { issuance_paused: true }, 'paused'],
    ['issuing ended', { registration_ends_at: at(-1) }, 'issuing_ended'],
    ['stopped', { status: 'closed' }, 'issuing_ended'],
    ['a draft', { status: 'draft' }, 'not_found'],
    ['no campaign', null, 'not_found'],
  ])('no coupon: %s', (_, over, view) => expect(couponViewState(null, over && campaign(over), NOW)).toBe(view))

  describe('on a phone with a wrong clock', () => {
    afterEach(() => vi.useRealTimers())

    it.each([-2 * 60, 2 * 60, 24 * 60])('that is %i minutes off, nothing changes', (minutes) => {
      vi.useFakeTimers({ now: new Date(at(minutes)) })
      expect(couponViewState({ status: 'active' }, campaign(), NOW)).toBe('active')
      expect(couponViewState({ status: 'active' }, campaign({ redeem_ends_at: at(-1) }), NOW)).toBe('ended')
      expect(couponViewState(null, campaign({ registration_starts_at: at(5) }), NOW)).toBe('not_started')
    })
  })
})

describe('refusalState: keys of issue_launch_coupon → states of docs/04 §4.5', () => {
  it.each([
    ['not_eligible', 'not_eligible'],
    ['duplicate_identity', 'duplicate'],
    ['email_domain_blocked', 'blocked'],
    ['account_not_confirmed', 'confirm'],
    ['telegram_required', 'telegram'],
    ['rate_limited', 'rate'],
    ['out_of_stock', 'out_of_stock'],
    ['campaign_not_found', 'not_found'],
    ['campaign_closed', 'closed'],
    ['not_authenticated', 'signed_out'],
  ])('%s → %s', (key, state) => {
    expect(refusalState(key)).toBe(state)
    expect(refusalState(`errors.${key}`)).toBe(state) // as `dbError` names it
  })

  it('has no state for anything else', () => {
    for (const key of [
      '',
      'generic',
      'errors.generic',
      'forbidden',
      'launch.profile.errRequired',
      'toString',
      '__proto__',
    ])
      expect(refusalState(key)).toBeNull()
  })
})
