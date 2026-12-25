import { describe, expect, it } from 'vitest'
import {
  deriveJoinState,
  toEventCardViewer,
  type JoinInitiative,
  type JoinMine,
  type JoinViewer,
} from '@/features/volunteer/join-state'
import type { JoinState } from '@/features/volunteer/types'

const START = '2026-12-19T05:00:00Z'
const END = '2026-12-19T08:00:00Z'
const before = new Date('2026-12-18T00:00:00Z')
const during = new Date('2026-12-19T06:00:00Z')
const after = new Date('2026-12-19T09:00:00Z')

const base: JoinInitiative = {
  status: 'published',
  startsAt: START,
  endsAt: END,
  signupDeadline: null,
  capacity: 10,
  registeredCount: 3,
  waitlistEnabled: true,
  gradeMin: null,
  gradeMax: null,
  own: false,
}
const member: JoinViewer = { isMember: true, grade: 9 }
const derive = (
  initiative: Partial<JoinInitiative> = {},
  mine: JoinMine = null,
  now: Date = before,
  viewer: JoinViewer = member,
) => deriveJoinState({ initiative: { ...base, ...initiative }, mine, viewer, now })
const mine = (status: NonNullable<JoinMine>['status'], confirmedAt: string | null = null): JoinMine => ({
  status,
  confirmedAt,
})

describe('deriveJoinState', () => {
  it('open: places left, or no limit', () => {
    expect(derive()).toBe('open')
    expect(derive({ capacity: null, registeredCount: 500 })).toBe('open')
  })
  it('waitlist and full', () => {
    expect(derive({ registeredCount: 10 })).toBe('waitlist')
    expect(derive({ registeredCount: 10, waitlistEnabled: false })).toBe('full')
  })
  it('closed: at the deadline, or at the start when there is none', () => {
    const signupDeadline = '2026-12-18T00:00:00Z'
    expect(derive({ signupDeadline })).toBe('closed')
    expect(derive({ signupDeadline }, null, new Date(before.getTime() - 1))).toBe('open')
    expect(derive({}, null, new Date(START))).toBe('closed')
    expect(derive({}, null, during)).toBe('closed')
    // The database looks at the deadline first, so sign-up may outlast the start.
    expect(derive({ signupDeadline: '2026-12-19T07:00:00Z' }, null, during)).toBe('open')
  })
  it("closed: somebody else's draft or proposal cannot be joined", () => {
    expect(derive({ status: 'draft' })).toBe('closed')
    expect(derive({ status: 'pending_approval' })).toBe('closed')
  })
  it('ineligible: outside the grades, or no grade while there are limits', () => {
    expect(derive({ gradeMin: 10 })).toBe('ineligible')
    expect(derive({ gradeMax: 8 })).toBe('ineligible')
    expect(derive({ gradeMin: 9, gradeMax: 9 })).toBe('open')
    expect(derive({ gradeMin: 5 }, null, before, { isMember: true, grade: null })).toBe('ineligible')
    expect(derive({}, null, before, { isMember: true, grade: null })).toBe('open')
  })
  it('unconfirmed: the school has not confirmed the student', () => {
    expect(derive({}, null, before, { isMember: false, grade: 9 })).toBe('unconfirmed')
  })
  it('past: from the end on, or completed', () => {
    expect(derive({}, null, new Date(END))).toBe('past')
    expect(derive({}, null, new Date(Date.parse(END) - 1))).toBe('closed')
    expect(derive({ status: 'completed' }, null, after)).toBe('past')
  })
  it('registered and waitlisted last until the end, then the action is over', () => {
    for (const now of [before, during]) {
      expect(derive({}, mine('registered'), now)).toBe('registered')
      expect(derive({}, mine('waitlisted'), now)).toBe('waitlisted')
    }
    expect(derive({}, mine('registered'), after)).toBe('past')
    expect(derive({}, mine('waitlisted'), after)).toBe('past')
  })
  it('a mark taken back is still a registration while the action runs', () => {
    expect(derive({}, mine('no_show'), during)).toBe('registered')
    expect(derive({ status: 'completed' }, mine('no_show'), after)).toBe('past')
  })
  it('pending and confirmed', () => {
    expect(derive({}, mine('attended'), during)).toBe('pending')
    expect(derive({}, mine('attended'), after)).toBe('pending')
    expect(derive({ status: 'completed' }, mine('attended', after.toISOString()), after)).toBe('confirmed')
  })
  it('cancelled by the organiser; my own cancellation lets me join again', () => {
    expect(derive({ status: 'cancelled' }, mine('cancelled'))).toBe('cancelled')
    expect(derive({ status: 'cancelled' })).toBe('cancelled')
    expect(derive({}, mine('cancelled'))).toBe('open')
    expect(derive({ registeredCount: 10 }, mine('cancelled'))).toBe('waitlist')
  })
  it('my own proposal, until it is published', () => {
    expect(derive({ status: 'pending_approval', own: true })).toBe('ownPending')
    expect(derive({ status: 'draft', own: true })).toBe('ownDraft')
    expect(derive({ own: true })).toBe('open')
    expect(derive({ own: true, status: 'cancelled' })).toBe('cancelled')
  })

  it('applies the order of P3 §5.8', () => {
    const stranger: JoinViewer = { isMember: false, grade: 5 }
    const worst = { registeredCount: 10, gradeMin: 9, signupDeadline: '2026-12-17T00:00:00Z' }
    // Each line removes the reason that won on the line above.
    expect(derive({ ...worst, status: 'draft', own: true }, mine('attended'), after, stranger)).toBe('ownDraft')
    expect(derive({ ...worst, status: 'cancelled' }, mine('attended', END), after, stranger)).toBe('cancelled')
    expect(derive(worst, mine('attended', END), after, stranger)).toBe('confirmed')
    expect(derive(worst, mine('attended'), after, stranger)).toBe('pending')
    expect(derive(worst, mine('registered'), before, stranger)).toBe('registered')
    expect(derive(worst, null, after, stranger)).toBe('past')
    expect(derive(worst, null, before, stranger)).toBe('unconfirmed')
    expect(derive(worst, null, before, { isMember: true, grade: 5 })).toBe('ineligible')
    expect(derive(worst, null, before)).toBe('closed')
    expect(derive({ ...worst, signupDeadline: null }, null, before)).toBe('waitlist')
    expect(derive({ gradeMin: 9 }, null, before)).toBe('open')
  })
})

describe('toEventCardViewer (docs/02 §5.7.1)', () => {
  it.each<[JoinState, string]>([
    ['open', 'none'],
    ['waitlist', 'none'],
    ['full', 'none'],
    ['unconfirmed', 'unconfirmed'],
    ['registered', 'registered'],
    ['waitlisted', 'waitlisted'],
    ['pending', 'pending'],
    ['confirmed', 'confirmed'],
    ['cancelled', 'cancelled'],
    ['ineligible', 'ineligible'],
    ['past', 'closed'],
    ['closed', 'closed'],
    ['ownPending', 'closed'],
    ['ownDraft', 'closed'],
  ])('%s → %s', (state, viewer) => expect(toEventCardViewer(state)).toBe(viewer))
})
