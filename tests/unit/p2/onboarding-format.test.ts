import { describe, expect, it } from 'vitest'
import { durationBucket, shortName } from '@/features/onboarding/format'

describe('shortName, as private.student_display_name writes it', () => {
  it.each([
    ['Аружан', 'Сейткали', 'Аружан С.'],
    [' Аружан ', ' сейткали ', 'Аружан С.'],
    ['Аружан', '', 'Аружан'],
    ['', '', ''],
  ])('%s %s → %s', (first, last, shown) => expect(shortName(first, last)).toBe(shown))
})

describe('durationBucket', () => {
  it.each([
    [0, '0-29'],
    [29_999, '0-29'],
    [30_000, '30-59'],
    [60_000, '60-119'],
    [120_000, '120-299'],
    [3_600_000, '300+'],
  ])('%i ms → %s', (ms, bucket) => {
    expect(durationBucket(ms)).toBe(bucket)
    expect(durationBucket(ms)).toMatch(/^\d+(-\d+|\+)?$/)
  })
})
