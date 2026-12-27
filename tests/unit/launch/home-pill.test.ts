import { describe, expect, it } from 'vitest'
import { pickHomePill, type HomePillInput } from '@/features/profile/home-pill'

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
