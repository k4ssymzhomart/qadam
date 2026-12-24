import { describe, expect, it } from 'vitest'
import { avatarPresets } from '@/config/avatars'
import { isArtName } from '@/config/art'
import { inviteStatus } from '@/features/admin/invites'
import { parseDomains } from '@/features/admin/schemas'
import { bucket } from '@/features/analytics/buckets'
import { parseAlmatyLocal, toAlmatyLocal } from '@/lib/dates'

describe('bucket', () => {
  it('names the range, never the value', () => {
    const edges = [0, 1, 4, 24]
    expect([-3, 0, 0.9, 1, 3.9, 4, 23, 24, 900].map((n) => bucket(n, edges))).toEqual([
      '0',
      '0',
      '0',
      '1-3',
      '1-3',
      '4-23',
      '4-23',
      '24+',
      '24+',
    ])
  })
})

describe('inviteStatus', () => {
  const now = Date.parse('2026-12-24T10:00:00Z')
  const fresh = { revoked_at: null, expires_at: '2027-01-01T00:00:00Z', used_count: 0, max_uses: 1 }
  it('puts a final state before the date', () => {
    expect(inviteStatus(fresh, now)).toBe('active')
    expect(inviteStatus({ ...fresh, expires_at: '2026-12-24T10:00:00Z' }, now)).toBe('expired')
    expect(inviteStatus({ ...fresh, used_count: 1, expires_at: '2026-12-01T00:00:00Z' }, now)).toBe('used')
    expect(inviteStatus({ ...fresh, used_count: 1, revoked_at: '2026-12-02T00:00:00Z' }, now)).toBe('revoked')
  })
})

it('parseDomains takes commas, spaces and @, once each', () => {
  expect(parseDomains(' Binom.kz, @students.binom.kz;binom.kz ')).toEqual(['binom.kz', 'students.binom.kz'])
  expect(parseDomains(' ')).toEqual([])
})

it('toAlmatyLocal is the inverse of parseAlmatyLocal, over midnight too', () => {
  expect(toAlmatyLocal('2026-12-31T20:30:00Z')).toBe('2027-01-01T01:30')
  expect(parseAlmatyLocal(toAlmatyLocal('2026-12-20T13:00:00.000Z'))!.toISOString()).toBe('2026-12-20T13:00:00.000Z')
})

it('every avatar picture exists', () => {
  expect(avatarPresets.filter((name) => !isArtName(name))).toEqual([])
})
