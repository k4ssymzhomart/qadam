import { describe, expect, it } from 'vitest'
import { emptyFilters, type FeedFilters } from '@/features/volunteer/feed-filters'
import { applyFeedFilters } from '@/features/volunteer/feed-query'

// The filters of /volunteer as they reach PostgREST (P3 §5.8).
const now = new Date('2026-12-10T05:00:00Z') // Thursday, 10:00 in Almaty

class Recorder {
  calls: unknown[][] = []
  eq(column: string, value: unknown) {
    return this.add('eq', column, value)
  }
  gte(column: string, value: unknown) {
    return this.add('gte', column, value)
  }
  lt(column: string, value: unknown) {
    return this.add('lt', column, value)
  }
  in(column: string, values: readonly unknown[]) {
    return this.add('in', column, values)
  }
  or(filters: string) {
    return this.add('or', filters)
  }
  private add(...call: unknown[]) {
    this.calls.push(call)
    return this
  }
}
const calls = (filters: Partial<FeedFilters>) =>
  applyFeedFilters(new Recorder(), { ...emptyFilters, ...filters }, now).calls.slice(2)

describe('applyFeedFilters', () => {
  it('always asks for published actions that are not over', () => {
    expect(applyFeedFilters(new Recorder(), emptyFilters, now).calls).toEqual([
      ['eq', 'status', 'published'],
      ['gte', 'ends_at', now.toISOString()],
    ])
  })

  it('counts an action without a limit as free', () => {
    expect(calls({ spots: 'free' })).toEqual([['or', 'capacity.is.null,spots_left.gt.0']])
    expect(calls({ spots: '10' })).toEqual([['or', 'capacity.is.null,spots_left.gte.10']])
  })

  it('separates the organisers without naming anybody', () => {
    expect(calls({ organiser: 'school' })).toEqual([['eq', 'organized_by_school', true]])
    expect(calls({ organiser: 'students' })).toEqual([
      ['eq', 'proposed_by_student', true],
      ['eq', 'organized_by_school', false],
    ])
    expect(calls({ organiser: 'teachers' })).toEqual([
      ['eq', 'proposed_by_student', false],
      ['eq', 'organized_by_school', false],
    ])
  })

  it('limits the start to days in Almaty', () => {
    expect(calls({ when: 'range', from: '2026-12-12', to: '2026-12-13' })).toEqual([
      ['gte', 'starts_at', '2026-12-11T19:00:00.000Z'],
      ['lt', 'starts_at', '2026-12-13T19:00:00.000Z'],
    ])
  })

  it('never lets the search text add a filter of its own', () => {
    const [call] = calls({ q: 'a),id.neq.(0%_*\\"' })
    expect(call![1]).toMatch(/^title\.ilike\.%[^,()\\*%]*%,summary\.ilike\.%[^,()\\*%]*%$/)
    expect(calls({ q: ' ,() ' })).toEqual([])
  })
})
