import { describe, expect, it } from 'vitest'
import { pickHomePill, scansToday, type HomePillInput } from '@/features/profile/home-pill'

const I6 = '20000000-0000-4000-a000-000000000006'
const nothing = { membershipUnconfirmed: false } satisfies HomePillInput
const activeCoupon = { slug: 'launch' }

describe('pickHomePill, rule 2 (P6)', () => {
  it('leads to the coupon of the campaign', () => {
    expect(pickHomePill({ ...nothing, activeCoupon })).toEqual({
      kind: 'coupon',
      href: '/me/coupon?c=launch',
      art: 'gift',
    })
  })

  it('stands between the scanner and everything else', () => {
    const all = {
      ...nothing,
      liveCampaignGrant: true,
      scanTargets: [{ id: I6 }],
      activeCoupon,
      eventSoon: { title: 'Субботник', category: 'ecology' as const },
      membershipUnconfirmed: true,
      needsRevision: { id: 'w1' },
      draft: { id: 'w2' },
      hasSignups: true,
    } satisfies HomePillInput
    const kinds = [
      pickHomePill(all),
      pickHomePill({ ...all, liveCampaignGrant: false }),
      pickHomePill({ ...all, scanTargets: [] }),
      pickHomePill({ ...all, liveCampaignGrant: false, scanTargets: [] }),
      pickHomePill({ ...all, liveCampaignGrant: false, scanTargets: [], activeCoupon: null }),
    ].map((pill) => pill.kind)
    expect(kinds).toEqual(['scanner', 'scanner', 'scanner', 'coupon', 'eventQr'])
  })
})

describe('pickHomePill, rule 1 for a coordinator of a live campaign (P6 §1)', () => {
  const at = (liveCampaignGrant: boolean, ...targets: string[]) =>
    pickHomePill({ ...nothing, liveCampaignGrant, scanTargets: targets.map((id) => ({ id })) })

  it('timur: a grant for the launch and one action to mark today lead to the action', () => {
    expect(at(true, I6)).toEqual({ kind: 'scanner', href: `/scan?initiative=${I6}`, art: 'pegboard' })
  })
  it('several actions, or none, lead to the scanner of the campaign', () => {
    expect(at(true, I6, 'i7')).toMatchObject({ kind: 'scanner', href: '/scan' })
    expect(at(true)).toMatchObject({ kind: 'scanner', href: '/scan' })
  })
  it('a grant whose campaign is over opens nothing', () => {
    expect(at(false).kind).toBe('findAction')
    expect(at(false, I6)).toMatchObject({ href: `/scan?initiative=${I6}` })
  })
})

describe('scansToday: «Сегодня ты на сканере» is said on the day of the buffet', () => {
  // the buffet takes coupons on 28 December from 10:00 to 15:30 in Almaty
  const buffet = { startsAt: '2026-12-28T05:00:00.000Z', endsAt: '2026-12-28T10:30:00.000Z' }
  it.each([
    ['the evening before', '2026-12-27T18:59:59.000Z', false],
    ['from midnight in Almaty', '2026-12-27T19:00:00.000Z', true],
    ['while it runs', '2026-12-28T07:00:00.000Z', true],
    ['when it is over', '2026-12-28T10:30:00.000Z', false],
  ])('%s', (_, now, said) => expect(scansToday([buffet], new Date(now))).toBe(said))

  it('a time that is not set is no limit, one of several campaigns is enough, and none is none', () => {
    const now = new Date('2026-12-20T07:00:00.000Z')
    expect(scansToday([{ startsAt: null, endsAt: null }], now)).toBe(true)
    expect(scansToday([buffet, { startsAt: '2026-12-01T05:00:00.000Z', endsAt: null }], now)).toBe(true)
    expect(scansToday([buffet, buffet], now)).toBe(false)
    expect(scansToday([], now)).toBe(false)
  })
})
