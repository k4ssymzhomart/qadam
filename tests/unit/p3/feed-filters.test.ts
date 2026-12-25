import { describe, expect, it } from 'vitest'
import {
  FEED_MAX,
  FEED_PAGE,
  countActiveFilters,
  emptyFilters,
  filterRange,
  isChipOn,
  parseFeedFilters,
  sanitizeSearch,
  serializeFeedFilters,
  toggleChip,
  type FeedFilters,
} from '@/features/volunteer/feed-filters'

const at = (local: string) => new Date(`${local}+05:00`)
const make = (over: Partial<FeedFilters>): FeedFilters => ({ ...emptyFilters, ...over })
/** What Next hands to a page as `searchParams`. */
const asRecord = (p: URLSearchParams) =>
  Object.fromEntries([...new Set(p.keys())].map((k) => [k, p.getAll(k).length > 1 ? p.getAll(k) : p.get(k)!]))

describe('parse and serialize', () => {
  it('reads an empty address as no filters and writes no parameters for them', () => {
    expect(parseFeedFilters({})).toEqual(emptyFilters)
    expect(emptyFilters.n).toBe(FEED_PAGE)
    expect(serializeFeedFilters(emptyFilters).toString()).toBe('')
  })

  it('writes the address of P3-S1', () => {
    expect(serializeFeedFilters(make({ when: 'week', spots: 'free' })).toString()).toBe('when=week&spots=free')
  })

  it.each<[string, FeedFilters]>([
    ['mine', make({ seg: 'mine' })],
    ['today', make({ when: 'today' })],
    ['month, more cards', make({ when: 'month', n: 90 })],
    ['a range', make({ when: 'range', from: '2026-12-19', to: '2026-12-24' })],
    ['a range without an end', make({ when: 'range', from: '2026-12-19' })],
    ['one category', make({ categories: ['ecology'] })],
    [
      'everything',
      make({
        when: 'week',
        format: 'hybrid',
        spots: '10',
        organiser: 'students',
        categories: ['ecology', 'city'],
        q: 'сбор книг',
        n: 60,
      }),
    ],
  ])('round trip: %s', (_, filters) => {
    expect(parseFeedFilters(asRecord(serializeFeedFilters(filters)))).toEqual(filters)
  })

  it('ignores what nobody could have chosen', () => {
    expect(
      parseFeedFilters({
        seg: 'all of them',
        when: 'yesterday',
        format: 'offline; drop',
        spots: '5',
        org: 'me',
        cat: ['ecology', 'cats', 'ecology'],
        n: '-5',
        other: 'x',
      }),
    ).toEqual(make({ categories: ['ecology'] }))
    expect(parseFeedFilters({ when: ['week', 'today'] }).when).toBe('week')
  })

  it('accepts only real dates and puts a reversed range right', () => {
    expect(parseFeedFilters({ when: 'range', from: '2026-02-31', to: 'x' })).toEqual(emptyFilters)
    expect(parseFeedFilters({ when: 'range', from: '9999-12-31' })).toEqual(emptyFilters)
    expect(parseFeedFilters({ when: 'range', from: '2026-12-24', to: '2026-12-19' })).toEqual(
      make({ when: 'range', from: '2026-12-19', to: '2026-12-24' }),
    )
    // dates without «Выбрать даты» mean nothing
    expect(parseFeedFilters({ when: 'week', from: '2026-12-19' })).toEqual(make({ when: 'week' }))
  })

  it('shows whole pages, up to what one request returns', () => {
    expect(parseFeedFilters({ n: '31' }).n).toBe(60)
    expect(parseFeedFilters({ n: '60' }).n).toBe(60)
    expect(parseFeedFilters({ n: '999999' }).n).toBe(FEED_MAX)
    for (const n of ['', '0', '1.5', '1e3', 'NaN']) expect(parseFeedFilters({ n }).n).toBe(FEED_PAGE)
  })
})

describe('sanitizeSearch', () => {
  it('drops what PostgREST and LIKE read as syntax', () => {
    expect(sanitizeSearch('100%_суб,бот(ник)*\\:.')).toBe('100субботник')
    expect(sanitizeSearch('title.ilike.*x*,id.neq.0)')).toBe('titleilikexidneq0')
  })
  it('collapses spaces and control characters', () => {
    expect(sanitizeSearch('  сбор \t\n  книг  ')).toBe('сбор книг')
    expect(sanitizeSearch('сбор\u0000книг')).toBe('сбор книг')
    expect(sanitizeSearch(' , ')).toBe('')
  })
  it('keeps 60 characters and never half of one', () => {
    expect(sanitizeSearch('я'.repeat(80))).toBe('я'.repeat(60))
    expect(sanitizeSearch('🌱'.repeat(80))).toBe('🌱'.repeat(60))
    expect(sanitizeSearch(`${'я'.repeat(59)} книга`)).toBe('я'.repeat(59))
  })
  it('is applied to the address', () => {
    expect(parseFeedFilters({ q: ' (суб) ' }).q).toBe('суб')
  })
})

describe('chips', () => {
  it('switches each chip on and off', () => {
    for (const chip of ['week', 'offline', 'online', 'spots'] as const) {
      expect(isChipOn(emptyFilters, chip)).toBe(false)
      const on = toggleChip(emptyFilters, chip)
      expect(isChipOn(on, chip)).toBe(true)
      expect(toggleChip(on, chip)).toEqual(emptyFilters)
    }
  })
  it('keeps the other filters, replaces the value of its own and starts at the first page', () => {
    const range = make({ when: 'range', from: '2026-12-19', to: '2026-12-24', format: 'online', q: 'книг', n: 90 })
    expect(toggleChip(range, 'week')).toEqual(make({ when: 'week', format: 'online', q: 'книг' }))
    expect(toggleChip(make({ format: 'online' }), 'offline').format).toBe('offline')
    expect(toggleChip(make({ spots: '10' }), 'spots').spots).toBe('free')
  })
})

describe('countActiveFilters', () => {
  it('counts filters, not the segment, the search or the page', () => {
    expect(countActiveFilters(emptyFilters)).toBe(0)
    expect(countActiveFilters(make({ seg: 'mine', q: 'книг', n: 90 }))).toBe(0)
    expect(countActiveFilters(make({ when: 'week', spots: 'free' }))).toBe(2)
    expect(
      countActiveFilters(
        make({ when: 'week', format: 'online', spots: '10', organiser: 'school', categories: ['ecology', 'city'] }),
      ),
    ).toBe(5)
  })
})

describe('filterRange', () => {
  const now = at('2026-12-16T12:00:00')
  it('is null without a date filter', () => expect(filterRange(emptyFilters, now)).toBeNull())
  it('today', () =>
    expect(filterRange(make({ when: 'today' }), now)).toEqual({
      from: at('2026-12-16T00:00:00'),
      to: at('2026-12-17T00:00:00'),
    }))
  it('this week, on Sunday 23:30 and on Monday 00:10', () => {
    const week = make({ when: 'week' })
    expect(filterRange(week, at('2026-12-20T23:30:00'))).toEqual({
      from: at('2026-12-14T00:00:00'),
      to: at('2026-12-21T00:00:00'),
    })
    expect(filterRange(week, at('2026-12-21T00:10:00'))).toEqual({
      from: at('2026-12-21T00:00:00'),
      to: at('2026-12-28T00:00:00'),
    })
  })
  it('this month', () =>
    expect(filterRange(make({ when: 'month' }), now)).toEqual({
      from: at('2026-12-01T00:00:00'),
      to: at('2027-01-01T00:00:00'),
    }))
  it('chosen dates, the last day included, and open ends', () => {
    expect(filterRange(make({ when: 'range', from: '2026-12-19', to: '2026-12-24' }), now)).toEqual({
      from: at('2026-12-19T00:00:00'),
      to: at('2026-12-25T00:00:00'),
    })
    expect(filterRange(make({ when: 'range', from: '2026-12-31' }), now)).toEqual({
      from: at('2026-12-31T00:00:00'),
      to: null,
    })
    expect(filterRange(make({ when: 'range', to: '2026-12-31' }), now)).toEqual({
      from: null,
      to: at('2027-01-01T00:00:00'),
    })
  })
})
