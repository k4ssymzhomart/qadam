import { describe, expect, it } from 'vitest'
import {
  deadlineLeft,
  hackathonStages,
  hackathonViewState,
  nextOrganiserStatus,
  shownStatus,
  teamFits,
  type HackathonStateInput,
} from '@/features/hackathons/state'
import type { HackathonStatus, HackathonViewState } from '@/features/hackathons/types'

const now = new Date('2026-12-15T07:00:00Z')
const base: HackathonStateInput = {
  status: 'registration_open',
  registrationOpensAt: '2026-12-10T04:00:00+00:00',
  registrationClosesAt: '2026-12-18T13:00:00+00:00',
  submissionDeadline: '2026-12-21T11:00:00+00:00',
  endsAt: '2026-12-21T13:00:00+00:00',
  eligible: true,
  unconfirmed: false,
  registered: null,
  led: [],
  minTeamSize: 2,
  maxTeamSize: 5,
  maxTeams: null,
  teams: 0,
  hasCertificate: false,
  now,
}
const state = (change: Partial<HackathonStateInput>) => hackathonViewState({ ...base, ...change })

/** The columns of the prompt (§9), each as a change of the input */
const viewers = {
  'no team': {},
  'lead, size fits': { led: [{ size: 3 }] },
  'lead, team too small': { led: [{ size: 1 }] },
  'lead, team too big': { led: [{ size: 6 }] },
  'registered member': { registered: { isLead: false, submittedAt: null } },
  'registered lead': { registered: { isLead: true, submittedAt: null } },
  submitted: { registered: { isLead: true, submittedAt: '2026-12-14T07:00:00+00:00' } },
  'deadline passed': {
    registered: { isLead: true, submittedAt: null },
    submissionDeadline: '2026-12-15T06:59:59+00:00',
  },
  'window closed': { led: [{ size: 3 }], registrationClosesAt: '2026-12-15T07:00:00+00:00' },
  'holds a certificate': { registered: { isLead: false, submittedAt: null }, hasCertificate: true },
} satisfies Record<string, Partial<HackathonStateInput>>

const expected: Record<HackathonStatus, Record<keyof typeof viewers, HackathonViewState>> = {
  announced: {
    'no team': 'soon',
    'lead, size fits': 'soon',
    'lead, team too small': 'soon',
    'lead, team too big': 'soon',
    'registered member': 'soon',
    'registered lead': 'soon',
    submitted: 'soon',
    'deadline passed': 'soon',
    'window closed': 'soon',
    'holds a certificate': 'soon',
  },
  registration_open: {
    'no team': 'buildTeam',
    'lead, size fits': 'register',
    'lead, team too small': 'sizeHint',
    'lead, team too big': 'sizeHint',
    'registered member': 'registered',
    'registered lead': 'registered',
    submitted: 'registered',
    'deadline passed': 'registered',
    'window closed': 'registrationClosed',
    'holds a certificate': 'registered',
  },
  in_progress: {
    'no team': 'running',
    'lead, size fits': 'running',
    'lead, team too small': 'running',
    'lead, team too big': 'running',
    'registered member': 'upload',
    'registered lead': 'upload',
    submitted: 'submitted',
    'deadline passed': 'submissionClosed',
    'window closed': 'running',
    'holds a certificate': 'upload',
  },
  judging: {
    'no team': 'judging',
    'lead, size fits': 'judging',
    'lead, team too small': 'judging',
    'lead, team too big': 'judging',
    'registered member': 'judging',
    'registered lead': 'judging',
    submitted: 'judging',
    'deadline passed': 'judging',
    'window closed': 'judging',
    'holds a certificate': 'judging',
  },
  finished: {
    'no team': 'results',
    'lead, size fits': 'results',
    'lead, team too small': 'results',
    'lead, team too big': 'results',
    'registered member': 'results',
    'registered lead': 'results',
    submitted: 'results',
    'deadline passed': 'results',
    'window closed': 'results',
    'holds a certificate': 'certificate',
  },
}

describe('hackathonViewState', () => {
  const statuses = Object.keys(expected) as HackathonStatus[]
  const cases = statuses.flatMap((status) =>
    (Object.keys(viewers) as (keyof typeof viewers)[]).map(
      (viewer) => [status, viewer, expected[status][viewer]] as const,
    ),
  )
  it.each(cases)('%s · %s → %s', (status, viewer, result) => {
    expect(state({ ...viewers[viewer], status })).toBe(result)
  })

  it('shows others the announcement only: another school, staff', () => {
    for (const status of statuses) expect(state({ status, eligible: false, led: [{ size: 3 }] })).toBe('readOnly')
    expect(state({ status: 'in_progress', eligible: false, registered: { isLead: false, submittedAt: null } })).toBe(
      'upload',
    )
  })

  it('sends an unconfirmed student to the school only while that would still open something here', () => {
    const waiting = (change: Partial<HackathonStateInput>) => state({ eligible: false, unconfirmed: true, ...change })
    expect(statuses.map((status) => [status, waiting({ status })])).toEqual([
      ['announced', 'readOnly'],
      ['registration_open', 'readOnly'],
      ['in_progress', 'running'],
      ['judging', 'judging'],
      ['finished', 'results'],
    ])
    expect(waiting({ registrationOpensAt: '2026-12-15T07:00:01+00:00' })).toBe('readOnly')
    expect(waiting({ registrationClosesAt: '2026-12-15T07:00:00+00:00' })).toBe('registrationClosed')
    expect(waiting({ maxTeams: 8, teams: 8 })).toBe('registrationClosed')
    expect(waiting({ status: 'finished', hasCertificate: true })).toBe('certificate') // from before the school took it back
  })

  it('sends the owner of a team that takes part there until its materials are due', () => {
    const owner = (change: Partial<HackathonStateInput>) =>
      state({ eligible: false, unconfirmed: true, registered: { isLead: true, submittedAt: null }, ...change })
    expect(owner({ registrationClosesAt: '2026-12-15T07:00:00+00:00' })).toBe('readOnly')
    expect(owner({ status: 'in_progress' })).toBe('readOnly')
    expect(owner({ status: 'in_progress', submissionDeadline: '2026-12-15T06:59:59+00:00' })).toBe('submissionClosed')
    expect(owner({ status: 'judging' })).toBe('judging')
    expect(owner({ status: 'finished' })).toBe('results')
  })

  it('closes the registration when it is full', () => {
    const led = [{ size: 3 }]
    expect(state({ led, maxTeams: 8, teams: 7 })).toBe('register')
    expect(state({ led, maxTeams: 8, teams: 8 })).toBe('registrationClosed')
    expect(state({ maxTeams: 8, teams: 9 })).toBe('registrationClosed')
    expect(state({ maxTeams: 8, teams: 8, registered: { isLead: true, submittedAt: null } })).toBe('registered')
  })

  it('waits for the window to open; without times it is open as long as the status says so', () => {
    const led = [{ size: 3 }]
    expect(state({ led, registrationOpensAt: '2026-12-15T07:00:01+00:00' })).toBe('soon')
    expect(state({ led, registrationOpensAt: '2026-12-15T07:00:00+00:00' })).toBe('register')
    expect(state({ led, registrationOpensAt: null, registrationClosesAt: null })).toBe('register')
  })

  it('looks for one team that fits among all I lead', () => {
    expect(state({ led: [{ size: 1 }, { size: 2 }] })).toBe('register')
    expect(state({ led: [{ size: 1 }, { size: 9 }] })).toBe('sizeHint')
    expect([1, 2, 5, 6].map((size) => teamFits(size, 2, 5))).toEqual([false, true, true, false])
  })

  it('takes materials until the deadline, or until the end when there is none', () => {
    const mine = { status: 'in_progress', registered: { isLead: true, submittedAt: null } } as const
    expect(state({ ...mine, submissionDeadline: '2026-12-15T07:00:00+00:00' })).toBe('upload') // the database says `>` too
    expect(state({ ...mine, submissionDeadline: null })).toBe('upload')
    expect(state({ ...mine, submissionDeadline: null, endsAt: '2026-12-15T06:00:00+00:00' })).toBe('submissionClosed')
    expect(state({ ...mine, endsAt: '2026-12-15T06:00:00+00:00' })).toBe('upload') // the deadline counts, not the end
  })
})

describe('shownStatus', () => {
  const shown = (change: Partial<HackathonStateInput>) => shownStatus({ ...base, ...change })

  it('does not call a registration open outside its window', () => {
    expect(shown({})).toBe('registration_open')
    expect(shown({ registrationOpensAt: null, registrationClosesAt: null })).toBe('registration_open')
    expect(shown({ registrationOpensAt: '2026-12-16T04:00:00+00:00' })).toBe('announced')
    expect(shown({ registrationClosesAt: '2026-12-15T07:00:00+00:00' })).toBe('announced')
  })

  it('leaves every other status as it is', () => {
    for (const status of ['announced', 'in_progress', 'judging', 'finished'] as const)
      expect(shown({ status, registrationClosesAt: '2026-12-01T07:00:00+00:00' })).toBe(status)
  })
})

describe('nextOrganiserStatus', () => {
  it('goes forward one step and never finishes', () => {
    const statuses: HackathonStatus[] = ['announced', 'registration_open', 'in_progress', 'judging', 'finished']
    expect(statuses.map(nextOrganiserStatus)).toEqual(['registration_open', 'in_progress', 'judging', null, null])
  })
})

describe('deadlineLeft', () => {
  const left = (deadline: string | null) => deadlineLeft(deadline, now)

  it('counts days, hours and minutes', () => {
    expect(left('2026-12-17T10:05:00+00:00')).toEqual({ days: 2, hours: 3, minutes: 5 })
    expect(left('2026-12-15T12:30:00+05:00')).toEqual({ days: 0, hours: 0, minutes: 30 })
  })

  it('never says «0 minutes» while there is time', () => {
    expect(left('2026-12-15T07:00:20+00:00')).toEqual({ days: 0, hours: 0, minutes: 1 })
    expect(left('2026-12-15T07:59:30+00:00')).toEqual({ days: 0, hours: 1, minutes: 0 })
  })

  it('has nothing to say when it is over or was never set', () => {
    expect(left('2026-12-15T07:00:00+00:00')).toBeNull()
    expect(left('2026-12-14T07:00:00+00:00')).toBeNull()
    expect(left(null)).toBeNull()
  })
})

describe('hackathonStages', () => {
  const dates = {
    registrationOpensAt: base.registrationOpensAt,
    registrationClosesAt: base.registrationClosesAt,
    startsAt: '2026-12-20T05:00:00+00:00',
    endsAt: base.endsAt,
    submissionDeadline: base.submissionDeadline,
  }
  const states = (status: HackathonStatus, at = now, change: Partial<typeof dates> = {}) =>
    hackathonStages({ ...dates, ...change, status, now: at }).map((s) => s.state)

  it('names four stages with the time each of them is about', () => {
    expect(hackathonStages({ ...dates, status: 'registration_open', now })).toEqual([
      { key: 'registration', at: dates.registrationClosesAt, state: 'now' },
      { key: 'start', at: dates.startsAt, state: 'next' },
      { key: 'deadline', at: dates.submissionDeadline, state: 'next' },
      { key: 'results', at: null, state: 'next' },
    ])
  })

  it('follows the status', () => {
    expect(states('announced')).toEqual(['next', 'next', 'next', 'next'])
    expect(states('registration_open')).toEqual(['now', 'next', 'next', 'next'])
    expect(states('in_progress')).toEqual(['done', 'done', 'now', 'next'])
    expect(states('judging')).toEqual(['done', 'done', 'done', 'now'])
    expect(states('finished')).toEqual(['done', 'done', 'done', 'done'])
  })

  it('follows the clock inside a status', () => {
    expect(states('registration_open', new Date('2026-12-09T00:00:00Z'))).toEqual(['next', 'next', 'next', 'next'])
    expect(states('registration_open', new Date('2026-12-19T00:00:00Z'))).toEqual(['done', 'next', 'next', 'next'])
    expect(states('in_progress', new Date('2026-12-21T12:00:00Z'))).toEqual(['done', 'done', 'done', 'next'])
  })

  it('uses the end when no deadline is set', () => {
    const stages = hackathonStages({ ...dates, submissionDeadline: null, status: 'in_progress', now })
    expect(stages[2]).toEqual({ key: 'deadline', at: dates.endsAt, state: 'now' })
  })
})
