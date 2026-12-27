import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearOfflineCaches } from '@/components/pwa/offline-storage'
import { defaultGrantExpiry } from '@/features/admin/grant-expiry'
import { pickHomePill } from '@/features/profile/home-pill'
import { parseAlmatyLocal } from '@/lib/dates'
import { formatGrade } from '@/lib/grade'

describe('formatGrade (docs/04 §8.2)', () => {
  it('follows the locale', () => {
    expect(formatGrade(9, 'ru')).toBe('9 класс')
    expect(formatGrade(9, 'kk')).toBe('9-сынып')
    expect(formatGrade(9, 'en')).toBe('Grade 9')
  })
})

describe('parseAlmatyLocal', () => {
  it('reads a datetime-local value as Almaty time', () => {
    expect(parseAlmatyLocal('2026-12-20T18:00')?.toISOString()).toBe('2026-12-20T13:00:00.000Z')
    expect(parseAlmatyLocal('2026-12-20T03:00')?.toISOString()).toBe('2026-12-19T22:00:00.000Z')
  })
  it('refuses everything else, impossible dates included', () => {
    for (const bad of [
      '',
      '2026-12-20',
      '2026-02-31T10:00',
      '2026-13-01T10:00',
      '2026-12-20T25:00',
      '2026-12-20T18:00Z',
    ])
      expect(parseAlmatyLocal(bad)).toBeNull()
  })
})

describe('defaultGrantExpiry (P2 §6 GrantSheet)', () => {
  const now = new Date('2026-12-24T12:00:00+05:00')
  it('initiative: the day after it ends, 23:59 in Almaty', () => {
    const endsAt = '2026-12-28T21:00:00Z' // 29 Dec 02:00 in Almaty
    expect(defaultGrantExpiry({ scope: 'initiative', endsAt }, now)?.toISOString()).toBe('2026-12-30T18:59:00.000Z')
  })
  it('campaign: two hours after redemption closes', () => {
    const redeemEndsAt = '2026-12-26T10:00:00Z'
    expect(defaultGrantExpiry({ scope: 'campaign', redeemEndsAt }, now)?.toISOString()).toBe('2026-12-26T12:00:00.000Z')
  })
  it('school: 31 May of the running school year', () => {
    expect(defaultGrantExpiry({ scope: 'school' }, now)?.toISOString()).toBe('2027-05-31T18:59:00.000Z')
    const april = new Date('2027-04-01T00:00:00Z')
    expect(defaultGrantExpiry({ scope: 'school' }, april)?.toISOString()).toBe('2027-05-31T18:59:00.000Z')
    const june = new Date('2027-06-01T00:00:00Z')
    expect(defaultGrantExpiry({ scope: 'school' }, june)?.toISOString()).toBe('2028-05-31T18:59:00.000Z')
  })
  it('offers nothing when the target has no end, or it has passed', () => {
    expect(defaultGrantExpiry({ scope: 'initiative', endsAt: null }, now)).toBeNull()
    expect(defaultGrantExpiry({ scope: 'campaign', redeemEndsAt: '2026-12-01T00:00:00Z' }, now)).toBeNull()
  })
  it('never goes past the 366 days the database allows', () => {
    const endsAt = '2028-06-01T00:00:00Z'
    expect(defaultGrantExpiry({ scope: 'initiative', endsAt }, now)!.getTime()).toBeLessThanOrEqual(
      now.getTime() + 366 * 86_400_000,
    )
  })
})

describe('pickHomePill (P2 §6)', () => {
  it('puts a live grant before the unconfirmed school, then falls back to finding an action', () => {
    expect(pickHomePill({ liveCampaignGrant: true, membershipUnconfirmed: true })).toEqual({
      kind: 'scanner',
      href: '/scan',
      art: 'pegboard',
    })
    expect(pickHomePill({ liveCampaignGrant: false, membershipUnconfirmed: true })).toEqual({
      kind: 'confirmSchool',
      art: 'gradcap',
    })
    expect(pickHomePill({ liveCampaignGrant: false, membershipUnconfirmed: false })).toEqual({
      kind: 'findAction',
      href: '/volunteer',
      art: 'compass',
    })
  })
})

describe('clearOfflineCaches (US-AUTH-12, C15)', () => {
  const fill = () => {
    for (const s of [localStorage, sessionStorage]) {
      s.clear()
      for (const k of ['qadam:qr:v1', 'qadam:coupon:v1:binom', 'qadam:go:binom', 'qadam-pref:segment', 'other'])
        s.setItem(k, '1')
    }
  }
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('removes every qadam: key from both storages and keeps device preferences', () => {
    fill()
    clearOfflineCaches()
    for (const s of [localStorage, sessionStorage])
      expect(Object.keys(s).sort()).toEqual(['other', 'qadam-pref:segment'])
  })

  it('honours keepPrefixes (the /login clean-up keeps launch attribution)', () => {
    fill()
    clearOfflineCaches({ keepPrefixes: ['qadam:go:'] })
    for (const s of [localStorage, sessionStorage])
      expect(Object.keys(s).sort()).toEqual(['other', 'qadam-pref:segment', 'qadam:go:binom'])
  })

  it('still clears one storage when the browser blocks the other', () => {
    fill()
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(() => clearOfflineCaches()).not.toThrow()
    expect(sessionStorage.getItem('qadam:qr:v1')).toBeNull()
  })
})
