import { describe, expect, it } from 'vitest'
import { almatyDay, shouldPing } from '@/features/analytics/activity'
import { actorKey, buildEventRow, gradeBand, platformFromUserAgent } from '@/features/analytics/context'
import { CLIENT_EVENTS, EVENTS, isClientEvent } from '@/features/analytics/events'

const SECRET = 'test-secret'
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
}

describe('analytics whitelist (docs/01 §12)', () => {
  it('has the 27 events, the two errors of P7 §5.10 and the eight client events', () => {
    expect(Object.keys(EVENTS)).toHaveLength(29)
    expect(CLIENT_EVENTS).toHaveLength(8)
    expect(isClientEvent('portal_viewed')).toBe(true)
    expect(isClientEvent('signup_completed')).toBe(false)
  })

  it('drops unknown events and invalid values, strips unknown properties', () => {
    expect(buildEventRow('page_viewed', {}, {}, SECRET)).toBeNull()
    expect(buildEventRow('portal_viewed', { segment: 'Аружан Сейткали' }, {}, SECRET)).toBeNull() // free text fails
    expect(
      buildEventRow(
        'search_performed',
        { surface: 'global', filters_count: 1, results_bucket: 'many', clicked: true },
        {},
        SECRET,
      ),
    ).toBeNull()
    const row = buildEventRow('portal_viewed', { segment: 'teacher', email: 'a@b.kz', query: 'name' }, {}, SECRET)
    expect(row?.props).toEqual({ segment: 'teacher', platform: 'other' })
  })

  it('keeps guests anonymous and keys users with an HMAC', () => {
    const guest = buildEventRow(
      'portal_viewed',
      { segment: 'student' },
      { userAgent: UA.android, standalone: false },
      SECRET,
    )
    expect(guest).toMatchObject({ actor_key: null, role: null, school_id: null })
    expect(guest?.props).toEqual({ segment: 'student', platform: 'android', standalone: false })

    const id = '10000000-0000-4000-a000-000000000005'
    const key = actorKey(id, SECRET)
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(key).toBe(actorKey(id, SECRET))
    expect(key).not.toContain(id)
    const user = buildEventRow(
      'app_opened',
      {},
      { userId: id, role: 'student', grade: 9, locale: 'kk', schoolId: 's1' },
      SECRET,
    )
    expect(user).toMatchObject({
      actor_key: key,
      role: 'student',
      school_id: 's1',
      props: { grade_band: '9-11', locale: 'kk' },
    })
  })

  it('parses platforms and grade bands', () => {
    expect(platformFromUserAgent(UA.iphone)).toBe('ios')
    expect(platformFromUserAgent(UA.ipad)).toBe('ios')
    expect(platformFromUserAgent(UA.android)).toBe('android')
    expect(platformFromUserAgent(UA.desktop)).toBe('desktop')
    expect(platformFromUserAgent('curl/8.0')).toBe('other')
    expect([5, 6, 7, 8, 9, 11, 4, 12, null].map((g) => gradeBand(g))).toEqual([
      '5-6',
      '5-6',
      '7-8',
      '7-8',
      '9-11',
      '9-11',
      undefined,
      undefined,
      undefined,
    ])
  })

  it('pings once per Almaty day', () => {
    expect(almatyDay(new Date('2026-12-14T18:59:00Z'))).toBe('2026-12-14') // 23:59 in Almaty
    expect(almatyDay(new Date('2026-12-14T19:01:00Z'))).toBe('2026-12-15') // 00:01 the next day
    expect(shouldPing(null, '2026-12-15')).toBe(true)
    expect(shouldPing('2026-12-15', '2026-12-15')).toBe(false)
    expect(shouldPing('2026-12-14', '2026-12-15')).toBe(true)
  })
})
