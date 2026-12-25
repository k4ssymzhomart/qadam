import { describe, expect, it, vi } from 'vitest'
import { maskEmail, suggestEmail } from '@/features/auth/email'
import { otpErrorKey } from '@/features/auth/otp'
import { withAuthRetry } from '@/features/auth/retry'
import { Email, InviteCode, NewPassword, Otp, SchoolCode } from '@/features/auth/schemas'
import { DB_ERROR_KEYS } from '@/lib/error-keys'
import { authError, dbError } from '@/lib/errors'
import ru from '../../../messages/ru.json'

describe('auth schemas (P2 §9.2)', () => {
  it('normalises email', () => {
    expect(Email.parse('  Aruzhan@Gmail.COM ')).toBe('aruzhan@gmail.com')
    for (const bad of ['', 'aruzhan', 'a@b', `${'a'.repeat(250)}@mail.kz`])
      expect(Email.safeParse(bad).success).toBe(false)
  })

  it('takes exactly six digits, spaces dropped', () => {
    expect(Otp.parse(' 123 456 ')).toBe('123456')
    for (const bad of ['12345', '1234567', '12345a', '']) expect(Otp.safeParse(bad).success).toBe(false)
  })

  it('wants 8 characters and at most the 72 bytes bcrypt reads', () => {
    expect(NewPassword.safeParse('a'.repeat(7)).success).toBe(false)
    expect(NewPassword.safeParse('a'.repeat(8)).success).toBe(true)
    expect(NewPassword.safeParse('a'.repeat(72)).success).toBe(true)
    expect(NewPassword.safeParse('a'.repeat(73)).success).toBe(false)
    expect(NewPassword.safeParse('я'.repeat(36)).success).toBe(true)
    expect(NewPassword.safeParse('я'.repeat(37)).success).toBe(false)
  })

  it('upper-cases school codes and swaps nothing', () => {
    expect(SchoolCode.parse(' bin om1 ')).toBe('BINOM1')
    expect(SchoolCode.parse('OIL0O1')).toBe('OIL0O1')
    for (const bad of ['BINOM', 'BINOM12', 'БИНОМ1', '']) expect(SchoolCode.safeParse(bad).success).toBe(false)
  })

  it.each(['kom demo 0001', 'DEMO-0001', 'KOM-DEMO-0001', 'demo0001', ' komdemo0001 '])('reads invite %j', (raw) => {
    expect(InviteCode.parse(raw)).toBe('KOM-DEMO-0001')
  })

  it('keeps a code whose own characters start with KOM, and refuses the wrong length', () => {
    expect(InviteCode.parse('KOMA-1234')).toBe('KOM-KOMA-1234')
    expect(InviteCode.parse('KOM-KOMA-1234')).toBe('KOM-KOMA-1234')
    for (const bad of ['', 'KOM', 'KOM-DEMO', 'KOM-DEMO-00012', 'KOM-ДЕМО-0001'])
      expect(InviteCode.safeParse(bad).success).toBe(false)
  })
})

describe('email helpers', () => {
  it('masks the local part', () => {
    expect(maskEmail('aruzhan@gmail.com')).toBe('a•••@gmail.com')
    expect(maskEmail('a@mail.kz')).toBe('a•••@mail.kz')
    expect(maskEmail('broken')).toBe('•••')
  })

  it('suggests the domain behind a typo and leaves real domains alone', () => {
    expect(suggestEmail('aru@gmial.com')).toBe('aru@gmail.com')
    expect(suggestEmail('aru@gmail.con')).toBe('aru@gmail.com')
    expect(suggestEmail('aru@gmail.ru')).toBe('aru@gmail.com')
    expect(suggestEmail('aru@mial.ru')).toBe('aru@mail.ru')
    for (const fine of [
      'aru@gmail.com',
      'aru@mail.ru',
      'aru@mail.com',
      'aru@mail.kz',
      'aru@binom.school',
      'aru',
      'aru@',
    ])
      expect(suggestEmail(fine)).toBeNull()
  })
})

describe('auth errors', () => {
  it('maps the four "another browser" codes to one key (C13)', () => {
    for (const code of [
      'pkce_code_verifier_not_found',
      'flow_state_not_found',
      'flow_state_expired',
      'bad_code_verifier',
    ])
      expect(authError({ code })).toEqual({ key: 'auth.errors.flow_state_not_found' })
  })

  it('only ever returns a key that has copy, also for a code typed into /login?error=', () => {
    const copy = ru.auth.errors as Record<string, string>
    const codes = ['invalid_credentials', 'email_not_confirmed', 'otp_expired', 'over_email_send_rate_limit']
    codes.push('over_request_rate_limit', 'email_address_invalid', 'weak_password', 'same_password', 'access_denied')
    codes.push('confirm_link', 'oauth_start', 'auth_callback', 'user_banned')
    for (const code of codes) {
      expect(authError({ code })).toEqual({ key: `auth.errors.${code}` })
      expect(copy[code], code).toBeTruthy()
    }
    for (const code of ['constructor', '__proto__', 'unexpected_failure', '<b>', undefined])
      expect(authError({ code })).toEqual({ key: 'auth.errors.generic' })
  })

  it('tells a wrong code from an old one by its age (Auth answers otp_expired for both)', () => {
    const sentAt = 1_000_000
    expect(otpErrorKey('otp_expired', sentAt, sentAt + 59 * 60_000)).toBe('auth.wrongCode')
    expect(otpErrorKey('otp_expired', sentAt, sentAt + 60 * 60_000)).toBe('auth.errors.otp_expired')
    expect(otpErrorKey('over_request_rate_limit', sentAt, sentAt)).toBe('auth.errors.over_request_rate_limit')
    expect(ru.auth.wrongCode).toBeTruthy()
  })

  it('knows every database key the P2 screens surface', () => {
    const keys = ['terms_required', 'name_required', 'school_required', 'grade_required', 'invite_invalid']
    keys.push(
      'already_onboarded',
      'rate_limited',
      'profile_missing',
      'guardian_consent_required',
      'only_verified_students',
    )
    keys.push('grade_too_low', 'already_verified', 'target_must_be_verified_student', 'role_change_not_supported')
    keys.push('display_name_is_derived', 'invalid_input', 'forbidden')
    for (const key of keys) {
      expect(DB_ERROR_KEYS.has(key), key).toBe(true)
      expect(dbError({ code: 'P0001', message: key })).toEqual({ key: `errors.${key}` })
      expect((ru.errors as Record<string, string>)[key], key).toBeTruthy()
    }
  })
})

describe('withAuthRetry (docs/03 §4.4)', () => {
  const limited = { error: { status: 429, code: 'over_request_rate_limit' } }
  const ok = { error: null }

  it('retries a rate-limited call up to 3 times with 1.5–3 s of jitter', async () => {
    const sleep = vi.fn(async () => {})
    const call = vi.fn().mockResolvedValueOnce(limited).mockResolvedValueOnce(limited).mockResolvedValue(ok)
    expect(await withAuthRetry(call, { sleep, random: () => 0.5 })).toBe(ok)
    expect(call).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls).toEqual([[2250], [2250]])
  })

  it('gives up after the third retry and returns the last answer', async () => {
    const call = vi.fn().mockResolvedValue(limited)
    expect(await withAuthRetry(call, { sleep: async () => {} })).toBe(limited)
    expect(call).toHaveBeenCalledTimes(4)
  })

  it('does not retry other errors, nor the 60 s email cooldown it could never outwait', async () => {
    for (const error of [
      { status: 400, code: 'invalid_credentials' },
      { status: 429, code: 'over_email_send_rate_limit' },
    ]) {
      const call = vi.fn().mockResolvedValue({ error })
      await withAuthRetry(call, { sleep: async () => {} })
      expect(call).toHaveBeenCalledOnce()
    }
  })
})
