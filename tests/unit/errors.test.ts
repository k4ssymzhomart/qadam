import { describe, expect, it } from 'vitest'
import { DB_ERROR_KEYS } from '@/lib/error-keys'
import { authError, dbError } from '@/lib/errors'

describe('error mapping (docs/03 §3.8)', () => {
  it('maps a known SQL key to errors.<key>', () => {
    expect(dbError({ code: 'P0001', message: 'initiative_full' })).toEqual({ key: 'errors.initiative_full' })
    expect(dbError({ code: '42501', message: 'not_authenticated' })).toEqual({ key: 'errors.not_authenticated' })
  })

  it('maps unknown 42501, PT429 and anything else', () => {
    expect(dbError({ code: '42501', message: 'permission denied for table x' })).toEqual({ key: 'errors.forbidden' })
    expect(dbError({ code: 'PT429', message: 'too many' })).toEqual({ key: 'errors.rate_limited' })
    expect(dbError({ code: '23505', message: 'duplicate key value' })).toEqual({ key: 'errors.generic' })
  })

  it('maps auth errors to auth.errors.<code> or generic', () => {
    expect(authError({ code: 'otp_expired' })).toEqual({ key: 'auth.errors.otp_expired' })
    expect(authError({ code: undefined })).toEqual({ key: 'auth.errors.generic' })
  })

  it('lists every docs/03 §8.13 key (base and delta rows) and work_changed of P5', () => {
    expect(DB_ERROR_KEYS.size).toBe(110)
    for (const key of ['rate_limited', 'join_code_invalid', 'correction_window_closed', 'work_changed'])
      expect(DB_ERROR_KEYS.has(key)).toBe(true)
  })
})
