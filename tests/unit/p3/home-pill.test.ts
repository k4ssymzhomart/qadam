import { describe, expect, it } from 'vitest'
import { findEventSoon, hasCampaignGrant, pickHomePill } from '@/features/profile/home-pill'

const nothing = { liveGrantToday: false, membershipUnconfirmed: false, scanTargets: [], eventSoon: null }
const eventSoon = { title: 'Субботник', category: 'ecology' as const }

describe('pickHomePill, rule 1 (a scanner today)', () => {
  it('leads to the one action that can be marked now, or to the picker', () => {
    expect(pickHomePill({ ...nothing, scanTargets: [{ id: 'a1' }] })).toEqual({
      kind: 'scanner',
      href: '/scan?initiative=a1',
      art: 'pegboard',
    })
    expect(pickHomePill({ ...nothing, scanTargets: [{ id: 'a1' }, { id: 'a2' }] })).toMatchObject({ href: '/scan' })
  })
  it('needs an action today: a grant for the school alone is not enough', () => {
    const grants = [{ scope: 'school' }, { scope: 'initiative' }] as const
    expect(pickHomePill({ ...nothing, liveGrantToday: hasCampaignGrant(grants) }).kind).toBe('findAction')
  })
  it('keeps the rule of P2 for a campaign grant, whose scanner comes first', () => {
    const liveGrantToday = hasCampaignGrant([{ scope: 'school' }, { scope: 'campaign' }])
    expect(pickHomePill({ ...nothing, liveGrantToday })).toMatchObject({ kind: 'scanner', href: '/scan' })
    expect(pickHomePill({ ...nothing, liveGrantToday, scanTargets: [{ id: 'a1' }] })).toMatchObject({ href: '/scan' })
  })
})

describe('pickHomePill, rules 3 to 7', () => {
  it('rule 3 shows the QR for the next event with the art of its category', () => {
    expect(pickHomePill({ ...nothing, eventSoon })).toEqual({
      kind: 'eventQr',
      href: '/me/qr',
      art: 'seedling',
      title: 'Субботник',
    })
  })
  it('rule 7 greets a new student and one who has been there differently', () => {
    expect(pickHomePill(nothing)).toEqual({ kind: 'findAction', href: '/volunteer', art: 'compass' })
    expect(pickHomePill({ ...nothing, hasSignups: true })).toEqual({
      kind: 'nextAction',
      href: '/volunteer',
      art: 'stairs',
    })
  })
  it('takes them in the order 1, 3, 4, 7', () => {
    const all = { ...nothing, scanTargets: [{ id: 'a1' }], eventSoon, membershipUnconfirmed: true }
    expect(pickHomePill(all).kind).toBe('scanner')
    expect(pickHomePill({ ...all, scanTargets: [] }).kind).toBe('eventQr')
    expect(pickHomePill({ ...all, scanTargets: [], eventSoon: null }).kind).toBe('confirmSchool')
    expect(pickHomePill(nothing).kind).toBe('findAction')
  })
})

describe('findEventSoon', () => {
  const event = {
    title: 'Субботник',
    category: 'ecology' as const,
    status: 'registered' as const,
    startsAt: '2026-12-19T10:00:00+05:00',
    endsAt: '2026-12-19T13:00:00+05:00',
  }
  const at = (time: string) => new Date(`2026-12-19T${time}+05:00`)

  it('from three hours before the start until the end', () => {
    expect(findEventSoon([event], at('06:59:59'))).toBeNull()
    expect(findEventSoon([event], at('07:00:00'))).toBe(event)
    expect(findEventSoon([event], at('11:00:00'))).toBe(event)
    expect(findEventSoon([event], at('12:59:59'))).toBe(event)
    expect(findEventSoon([event], at('13:00:00'))).toBeNull()
  })
  it('only for a place in the list', () => {
    for (const status of ['waitlisted', 'cancelled', 'attended', 'no_show'] as const)
      expect(findEventSoon([{ ...event, status }], at('09:00:00'))).toBeNull()
  })
  it('takes the earliest of several', () => {
    const later = { ...event, title: 'Сбор книг', startsAt: '2026-12-19T11:00:00+05:00' }
    expect(findEventSoon([later, event], at('09:00:00'))).toBe(event)
  })
})
