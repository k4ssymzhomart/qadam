import { describe, expect, it } from 'vitest'
import {
  formatCardDateTime,
  formatDate,
  formatDateWithYear,
  formatNumber,
  formatOverline,
  formatRelative,
  formatShortDate,
  formatTime,
  formatWeekdayShort,
} from '@/lib/dates'

const at = new Date('2026-12-14T10:00:00+05:00') // 14 Dec 2026, 10:00 in Almaty

describe('server date formatting (docs/02 §8.4)', () => {
  it('formats dates in Asia/Almaty with British English', () => {
    expect(formatDate(at, 'ru')).toBe('14 декабря')
    expect(formatDate(at, 'kk')).toBe('14 желтоқсан')
    expect(formatDate(at, 'en')).toBe('14 December')
    expect(formatDateWithYear(at, 'en')).toBe('14 December 2026')
    expect(formatDateWithYear(at, 'kk')).toBe('2026 ж. 14 желтоқсан')
  })

  it('uses 24-hour time in every locale', () => {
    for (const locale of ['ru', 'kk', 'en'] as const) expect(formatTime(at, locale)).toBe('10:00')
    expect(formatTime(new Date('2026-12-14T18:30:00+05:00'), 'en')).toBe('18:30')
  })

  it('matches the reference table for the other styles', () => {
    expect(formatCardDateTime(at, 'ru')).toBe('пн, 14 дек., 10:00')
    expect(formatCardDateTime(at, 'en')).toBe('Mon 14 Dec, 10:00')
    expect(formatOverline(at, 'ru')).toBe('Понедельник, 14 декабря')
    expect(formatShortDate(at, 'kk')).toBe('14 жел.')
    expect(formatWeekdayShort(at, 'kk')).toBe('дс')
    expect(formatRelative(new Date(at.getTime() - 2 * 3_600_000), 'ru', at)).toBe('2 часа назад')
    expect(formatRelative(new Date(at.getTime() - 86_400_000), 'en', at)).toBe('yesterday')
    expect(formatNumber(1240, 'ru')).toBe('1\u00a0240') // no-break space (Intl output, unchanged)
    expect(formatNumber(2.4, 'en')).toBe('2.4')
  })
})
