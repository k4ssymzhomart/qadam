import { describe, expect, it } from 'vitest'
import { findOverlap } from '@/features/volunteer/overlap'

const slot = (id: string, from: string, to: string) => ({
  id,
  title: id,
  startsAt: `2026-12-19T${from}:00+05:00`,
  endsAt: `2026-12-19T${to}:00+05:00`,
})
const candidate = slot('new', '10:00', '13:00')

describe('findOverlap', () => {
  it('finds an action at the same time', () => {
    for (const mine of [
      slot('starts inside', '12:59', '15:00'),
      slot('ends inside', '08:00', '10:01'),
      slot('inside', '11:00', '12:00'),
      slot('around', '09:00', '14:00'),
      slot('same time', '10:00', '13:00'),
    ])
      expect(findOverlap(candidate, [mine])).toBe(mine)
  })
  it('lets one action start when another ends', () => {
    expect(findOverlap(candidate, [slot('before', '08:00', '10:00'), slot('after', '13:00', '15:00')])).toBeNull()
    expect(findOverlap(candidate, [])).toBeNull()
  })
  it('never reports the action itself', () => {
    expect(findOverlap(candidate, [candidate])).toBeNull()
  })
  it('names the earliest of several, whatever their order', () => {
    const early = slot('early', '09:00', '11:00')
    expect(findOverlap(candidate, [slot('late', '12:00', '14:00'), early])).toBe(early)
  })
  it('compares instants, not text', () => {
    const utc = { id: 'utc', title: 'utc', startsAt: '2026-12-19T07:00:00Z', endsAt: '2026-12-19T09:00:00Z' } // 12:00–14:00
    expect(findOverlap(candidate, [utc])).toBe(utc)
  })
})
