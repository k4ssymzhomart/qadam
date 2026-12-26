import { describe, expect, it } from 'vitest'
import { primaryActionForWork, timelineFromWork } from '@/features/works/status'

describe('primaryActionForWork', () => {
  it.each([
    ['draft', false, 'submit'],
    ['submitted', false, 'none'],
    ['needs_revision', false, 'revise'],
    ['reviewed', false, 'share'],
    ['reviewed', true, 'certificate'],
  ] as const)('%s, defended: %s → %s', (status, defended, action) => {
    expect(primaryActionForWork({ status, defended, mine: true })).toBe(action)
  })

  it('gives others nothing', () => {
    for (const status of ['draft', 'submitted', 'needs_revision', 'reviewed'] as const)
      for (const defended of [false, true]) expect(primaryActionForWork({ status, defended, mine: false })).toBe('none')
  })

  it('goes on with a defended work that the teacher has reopened', () => {
    expect(primaryActionForWork({ status: 'needs_revision', defended: true, mine: true })).toBe('revise')
    expect(primaryActionForWork({ status: 'submitted', defended: true, mine: true })).toBe('none')
  })

  it('opens no certificate that is not there', () => {
    expect(primaryActionForWork({ status: 'reviewed', defended: true, mine: true, hasCertificate: false })).toBe(
      'share',
    )
    expect(primaryActionForWork({ status: 'reviewed', defended: true, mine: true, hasCertificate: true })).toBe(
      'certificate',
    )
  })
})

describe('timelineFromWork', () => {
  const at = (day: number, time = '10:00') => `2026-12-${String(day).padStart(2, '0')}T${time}:00+00:00`
  const review = (decision: 'reviewed' | 'needs_revision', created_at: string, defended_at: string | null = null) => ({
    decision,
    created_at,
    defended_at,
  })
  const kinds = (events: { kind: string }[]) => events.map((e) => e.kind)

  it('starts with the draft', () => {
    expect(timelineFromWork({ createdAt: at(1), submittedAt: null, status: 'draft', reviews: [] })).toEqual([
      { kind: 'created', at: at(1) },
    ])
  })

  it('tells the whole way, the newest first', () => {
    const reviews = [review('needs_revision', at(5)), review('reviewed', at(9))]
    expect(timelineFromWork({ createdAt: at(1), submittedAt: at(7), status: 'reviewed', reviews })).toEqual([
      { kind: 'reviewed', at: at(9) },
      { kind: 'submitted', at: at(7) },
      { kind: 'needs_revision', at: at(5) },
      { kind: 'created', at: at(1) },
    ])
  })

  it('does not depend on the order or the notation of the times', () => {
    const reviews = [
      review('reviewed', '2026-12-09T10:00:00.123456+00:00'),
      review('needs_revision', '2026-12-05T15:00:00+05:00'),
    ]
    const events = timelineFromWork({
      createdAt: '2026-12-01T00:00:00Z',
      submittedAt: at(7),
      status: 'reviewed',
      reviews,
    })
    expect(kinds(events)).toEqual(['reviewed', 'submitted', 'needs_revision', 'created'])
  })

  it('puts the defence above the decision it came with', () => {
    const reviews = [review('reviewed', at(9), at(9))]
    const events = timelineFromWork({ createdAt: at(1), submittedAt: at(7), status: 'reviewed', reviews })
    expect(kinds(events)).toEqual(['defended', 'reviewed', 'submitted', 'created'])
  })

  it('does not call a defence recorded later a second review', () => {
    const reviews = [review('reviewed', at(9)), review('reviewed', at(12), at(12))]
    const events = timelineFromWork({ createdAt: at(1), submittedAt: at(7), status: 'reviewed', reviews })
    expect(events.slice(0, 2)).toEqual([
      { kind: 'defended', at: at(12) },
      { kind: 'reviewed', at: at(9) },
    ])
    expect(events).toHaveLength(4)
  })

  it('shows a second review after the work was reopened', () => {
    const reviews = [review('reviewed', at(5)), review('needs_revision', at(6)), review('reviewed', at(9))]
    const events = timelineFromWork({ createdAt: at(1), submittedAt: at(8), status: 'reviewed', reviews })
    expect(kinds(events)).toEqual(['reviewed', 'submitted', 'needs_revision', 'reviewed', 'created'])
  })

  it('forgets a submission that was taken back', () => {
    expect(kinds(timelineFromWork({ createdAt: at(1), submittedAt: at(2), status: 'draft', reviews: [] }))).toEqual([
      'created',
    ])
    const events = timelineFromWork({
      createdAt: at(1),
      submittedAt: at(7),
      status: 'draft',
      reviews: [review('needs_revision', at(5))],
    })
    expect(kinds(events)).toEqual(['needs_revision', 'created'])
  })

  it('does not claim that a draft was made after it was sent', () => {
    // The rows of the seed say so: they were written in one go.
    const events = timelineFromWork({
      createdAt: at(20),
      submittedAt: at(7),
      status: 'reviewed',
      reviews: [review('reviewed', at(9))],
    })
    expect(kinds(events)).toEqual(['reviewed', 'submitted'])
  })
})
