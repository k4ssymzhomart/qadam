import { describe, expect, it } from 'vitest'
import {
  formatCardDateTime,
  formatDate,
  formatDateRange,
  formatDateWithYear,
  formatFileSize,
  formatNumber,
  formatOverline,
  formatRelative,
  formatShortDate,
  formatShortDateTime,
  formatShortDateWithYear,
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

  it('writes ranges and deadlines short, in the day of Almaty', () => {
    const night = '2026-12-14T19:30:00Z' // 15 Dec, 00:30 in Almaty
    expect((['ru', 'kk', 'en'] as const).map((locale) => formatDateRange(at, night, locale))).toEqual([
      '14–15 дек.',
      '14–15 жел.',
      '14\u2009–\u200915 Dec', // thin spaces (Intl output, unchanged)
    ])
    expect(formatDateRange(at, at, 'ru')).toBe('14 дек.')
    expect(formatDateRange('2026-11-30T10:00:00Z', '2026-12-02T10:00:00Z', 'ru')).toBe('30 нояб. – 2 дек.')
    expect(formatShortDateTime(night, 'ru')).toBe('15 дек., 00:30')
    expect(formatShortDateWithYear(at, 'kk')).toBe('2026 ж. 14 жел.')
  })

  it('writes the size of a file for people', () => {
    const size = (bytes: number, locale: 'ru' | 'kk' | 'en') => formatFileSize(bytes, locale).replace(/\s/g, ' ')
    expect(size(2.4 * 1024 * 1024, 'ru')).toBe('2,4 МБ')
    expect(size(2.4 * 1024 * 1024, 'en')).toBe('2.4 MB')
    expect(size(20 * 1024 * 1024, 'kk')).toMatch(/^20 [MМ]Б$/) // the data of `Intl` has a Latin M here
    expect(size(60 * 1024, 'ru')).toBe('60 кБ')
    expect(size(12, 'en')).toBe('1 kB')
  })
})
