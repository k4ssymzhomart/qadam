import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { attendanceFeedback, markWindow } from '@/features/attendance/feedback'
import type { AttendanceFeedback, MarkRow } from '@/features/attendance/types'
import type { Locale } from '@/i18n/locales'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'

const row = (over: Partial<MarkRow> = {}): MarkRow => ({
  result: 'marked',
  signup_id: 's1',
  user_id: 'u1',
  display_name: 'Аружан С.',
  avatar_preset: null,
  grade: 9,
  status: 'attended',
  ...over,
})
const nobody = {
  signup_id: null,
  user_id: null,
  display_name: null,
  grade: null,
  status: null,
}
const messages: Record<Locale, typeof ru> = { ru, kk, en }
const say = (f: AttendanceFeedback, locale: Locale = 'ru') =>
  createTranslator({ locale, messages: messages[locale] })(f.key as 'attendance.present', f.values)

describe('attendanceFeedback', () => {
  it('marked', () => {
    expect(attendanceFeedback(row())).toEqual({
      tone: 'success',
      key: 'attendance.markedToast',
      values: { name: 'Аружан С.' },
    })
    expect(attendanceFeedback(row(), { name: 'Аружан Серикова' }).values).toEqual({ name: 'Аружан Серикова' })
    expect(say(attendanceFeedback(row({ display_name: null })))).toBe('На месте')
  })
  it('a mark taken back does not say that the student is there', () => {
    expect(attendanceFeedback(row({ status: 'no_show' }))).toEqual({
      tone: 'info',
      key: 'attendance.unmarked',
    })
    expect(attendanceFeedback(row({ result: 'already_marked', status: 'no_show' })).key).toBe('attendance.unmarked')
  })
  it('already_marked, with the time when it is known', () => {
    expect(attendanceFeedback(row({ result: 'already_marked' }), { time: '10:02' })).toEqual({
      tone: 'info',
      key: 'attendance.already',
      values: { time: '10:02' },
    })
    expect(say(attendanceFeedback(row({ result: 'already_marked' })))).toBe('Аружан С. — уже отмечено')
  })
  it('already_confirmed and not_registered', () => {
    expect(attendanceFeedback(row({ result: 'already_confirmed' }))).toEqual({
      tone: 'info',
      key: 'attendance.alreadyConfirmed',
    })
    expect(attendanceFeedback(row({ result: 'not_registered', status: null }))).toEqual({
      tone: 'warning',
      key: 'attendance.notOnList',
    })
  })
  it('a code of nobody and a code of something else look the same', () => {
    const wrong = { tone: 'error', key: 'attendance.codeWrong' }
    expect(attendanceFeedback(row({ result: 'invalid_token', ...nobody }))).toEqual(wrong)
    expect(attendanceFeedback({ local: 'wrong_code' })).toEqual(wrong)
  })
  it.each([
    ['cannot_mark_self', 'warning'],
    ['too_early', 'warning'],
    ['qr_window_closed', 'warning'],
    ['attendance_window_closed', 'warning'],
    ['initiative_not_active', 'warning'],
    ['forbidden', 'error'],
    ['rate_limited', 'error'],
    ['offline', 'error'],
  ])('refusal %s', (error, tone) => {
    expect(attendanceFeedback({ error })).toEqual({ tone, key: `errors.${error}` })
    expect(attendanceFeedback({ error: `errors.${error}` })).toEqual({ tone, key: `errors.${error}` })
  })
  it('never shows a raw database message or an unknown result', () => {
    const generic = { tone: 'error', key: 'errors.generic' }
    expect(attendanceFeedback({ error: 'duplicate key value violates …' })).toEqual(generic)
    expect(attendanceFeedback(row({ result: 'later' }))).toEqual(generic)
  })
  it('has every text in the three languages', () => {
    const all = [
      ...['marked', 'already_marked', 'already_confirmed', 'not_registered', 'invalid_token'].map((result) =>
        attendanceFeedback(row({ result }), { time: '10:02' }),
      ),
      attendanceFeedback(row({ result: 'already_marked' })),
      attendanceFeedback(row({ result: 'already_marked', display_name: null })),
      attendanceFeedback(row({ display_name: null })),
      attendanceFeedback(row({ status: 'no_show' })),
      attendanceFeedback({ error: 'too_early' }),
      attendanceFeedback({ error: '?' }),
    ]
    for (const locale of ['ru', 'kk', 'en'] as const)
      for (const f of all) expect(say(f, locale)).not.toMatch(/^(attendance|errors)\.|[{}]/)
  })
})

describe('markWindow (Δ3 item 7)', () => {
  const at = (now: string) =>
    markWindow({ startsAt: '2026-12-19T05:00:00Z', endsAt: '2026-12-19T08:00:00Z', now: new Date(now) })
  it('opens one hour before the start', () => {
    expect(at('2026-12-19T03:59:59Z')).toBe('early')
    expect(at('2026-12-19T04:00:00Z')).toBe('open')
  })
  it('scans until six hours after the end, then by the list for 14 days', () => {
    expect(at('2026-12-19T14:00:00Z')).toBe('open')
    expect(at('2026-12-19T14:00:01Z')).toBe('manualOnly')
    expect(at('2027-01-02T08:00:00Z')).toBe('manualOnly')
    expect(at('2027-01-02T08:00:01Z')).toBe('closed')
  })
})
