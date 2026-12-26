import { describe, expect, it } from 'vitest'
import {
  almatyIso,
  checkHackathon,
  hackathonIdSchema,
  hackathonSchema,
  hackathonStatusSchema,
  materialsSchema,
  registerSchema,
  submitMaterialsSchema,
} from '@/features/hackathons/schemas'
import type { HackathonFormValues } from '@/features/hackathons/types'
import { fieldErrors } from '@/features/works/field-errors'

const hackathon = '40000000-0000-4000-a000-000000000001'
const team = '30000000-0000-4000-a000-000000000001'
const n = (length: number) => 'я'.repeat(length)

const values: HackathonFormValues = {
  id: null,
  title: 'BINOM Hack',
  summary: '',
  description: '',
  registrationOpensAt: '',
  registrationClosesAt: '2026-12-18T18:00',
  startsAt: '2026-12-20T10:00',
  endsAt: '2026-12-21T18:00',
  submissionDeadline: '2026-12-21T16:00',
  minTeamSize: 2,
  maxTeamSize: 5,
  maxTeams: null,
  partnerId: null,
  visibility: 'school',
}
const refused = (change: Partial<HackathonFormValues>) => {
  const result = hackathonSchema.safeParse({ ...values, ...change })
  if (result.success) return {}
  return Object.fromEntries(Object.entries(fieldErrors(result.error)).map(([field, e]) => [field, e!.key]))
}

describe('hackathonSchema', () => {
  it('reads every time on the clock of Almaty', () => {
    expect(hackathonSchema.parse(values)).toEqual({
      ...values,
      id: undefined,
      summary: null,
      description: null,
      registrationOpensAt: null,
      registrationClosesAt: '2026-12-18T18:00:00+05:00',
      startsAt: '2026-12-20T10:00:00+05:00',
      endsAt: '2026-12-21T18:00:00+05:00',
      submissionDeadline: '2026-12-21T16:00:00+05:00',
      openRegistrationNow: false,
    })
    expect(new Date(almatyIso('2026-12-20T10:00')!).toISOString()).toBe('2026-12-20T05:00:00.000Z')
  })

  it('refuses a time that no clock shows', () => {
    for (const wrong of [
      '',
      '2026-12-20',
      '2026-12-20T',
      'T10:00',
      '2026-02-31T10:00',
      '2026-12-20T24:00',
      '0026-12-20T10:00',
      '2026-12-20T10:00Z',
    ])
      expect(almatyIso(wrong)).toBeNull()
  })

  it('needs a start and an end; the other dates may stay empty, but not half filled', () => {
    expect(refused({ startsAt: '' })).toEqual({ startsAt: 'hackathons.builder.errDate' })
    expect(refused({ endsAt: '2026-12-21T' })).toEqual({ endsAt: 'hackathons.builder.errDate' })
    expect(refused({ registrationClosesAt: '', submissionDeadline: '' })).toEqual({})
    expect(refused({ registrationClosesAt: '2026-12-18T' })).toEqual({
      registrationClosesAt: 'hackathons.builder.errDate',
    })
    expect(refused({ registrationOpensAt: '2026-02-30T10:00' })).toEqual({
      registrationOpensAt: 'hackathons.builder.errDate',
    })
    expect(refused({ submissionDeadline: 'завтра' })).toEqual({ submissionDeadline: 'hackathons.builder.errDate' })
  })

  it('ends after the start', () => {
    const end = { endsAt: 'hackathons.builder.errEnd' }
    expect(refused({ endsAt: '2026-12-20T10:00', submissionDeadline: '' })).toEqual(end)
    expect(refused({ endsAt: '2026-12-19T18:00', submissionDeadline: '' })).toEqual(end)
    expect(refused({ endsAt: '2026-12-20T10:01', submissionDeadline: '' })).toEqual({})
  })

  it('closes the registration by the start, and after it was opened', () => {
    const early = { registrationClosesAt: 'hackathons.builder.errRegistration' }
    const order = { registrationClosesAt: 'hackathons.builder.errRegistrationOrder' }
    expect(refused({ registrationClosesAt: '2026-12-20T10:00' })).toEqual({})
    expect(refused({ registrationClosesAt: '2026-12-20T10:01' })).toEqual(early)
    expect(refused({ registrationOpensAt: '2026-12-18T18:00' })).toEqual(order)
    expect(refused({ registrationOpensAt: '2026-12-19T18:00' })).toEqual(order)
    expect(refused({ registrationOpensAt: '2026-12-10T09:00' })).toEqual({})
  })

  it('opens the registration before the start, also without a closing time', () => {
    const opens = (registrationOpensAt: string) => refused({ registrationOpensAt, registrationClosesAt: '' })
    expect(opens('2026-12-20T09:59')).toEqual({})
    expect(opens('2026-12-20T10:00')).toEqual({ registrationOpensAt: 'hackathons.builder.errRegistrationOpens' })
  })

  it('takes the materials between the start and the end', () => {
    const deadline = { submissionDeadline: 'hackathons.builder.errDeadline' }
    expect(refused({ submissionDeadline: '2026-12-20T10:00' })).toEqual({})
    expect(refused({ submissionDeadline: '2026-12-21T18:00' })).toEqual({})
    expect(refused({ submissionDeadline: '2026-12-20T09:59' })).toEqual(deadline)
    expect(refused({ submissionDeadline: '2026-12-21T18:01' })).toEqual(deadline)
  })

  it('has teams of 1 to 10', () => {
    const sizes = (minTeamSize: number, maxTeamSize: number) => refused({ minTeamSize, maxTeamSize })
    expect(sizes(1, 10)).toEqual({})
    expect(sizes(3, 3)).toEqual({})
    expect(sizes(0, 5)).toEqual({ minTeamSize: 'hackathons.builder.errSize' })
    expect(sizes(2, 11)).toEqual({ maxTeamSize: 'hackathons.builder.errSize' })
    expect(sizes(2.5, NaN)).toEqual({
      minTeamSize: 'hackathons.builder.errSize',
      maxTeamSize: 'hackathons.builder.errSize',
    })
    expect(sizes(5, 2)).toEqual({ minTeamSize: 'hackathons.builder.errTeamSize' })
  })

  it('may limit the number of teams', () => {
    const teams = (maxTeams: number | null) => refused({ maxTeams })
    expect([teams(null), teams(1), teams(1000)]).toEqual([{}, {}, {}])
    for (const wrong of [0, -1, 1.5, 1001, NaN])
      expect(teams(wrong)).toEqual({ maxTeams: 'hackathons.builder.errMaxTeams' })
  })

  it('limits the texts like the database', () => {
    expect([2, 3, 140, 141].map((length) => Object.values(refused({ title: n(length) })))).toEqual([
      ['hackathons.builder.errTitle'],
      [],
      [],
      ['hackathons.builder.errTitle'],
    ])
    expect(refused({ summary: n(280), description: n(8000) })).toEqual({})
    expect(refused({ summary: n(281), description: n(8001) })).toEqual({
      summary: 'hackathons.builder.errSummary',
      description: 'hackathons.builder.errDescription',
    })
  })

  it('names every wrong field at once', () => {
    expect(
      refused({
        title: '',
        startsAt: '',
        endsAt: '2026-12-21T18:00',
        submissionDeadline: '',
        minTeamSize: 6,
        maxTeams: 0,
      }),
    ).toEqual({
      title: 'hackathons.builder.errTitle',
      startsAt: 'hackathons.builder.errDate',
      minTeamSize: 'hackathons.builder.errTeamSize',
      maxTeams: 'hackathons.builder.errMaxTeams',
    })
    expect(
      refused({ endsAt: '2026-12-19T10:00', registrationClosesAt: '2026-12-20T11:00', submissionDeadline: '' }),
    ).toEqual({
      registrationClosesAt: 'hackathons.builder.errRegistration',
      endsAt: 'hackathons.builder.errEnd',
    })
  })

  it('does not judge a deadline while the start and the end contradict each other', () => {
    expect(refused({ endsAt: '2026-12-19T10:00' })).toEqual({ endsAt: 'hackathons.builder.errEnd' })
  })

  it('answers the same in the browser', () => {
    expect(checkHackathon(values)).toEqual({})
    expect(checkHackathon({ ...values, title: '' })).toEqual({ title: { key: 'hackathons.builder.errTitle' } })
  })

  it('keeps the paragraphs of the rules and drops what the form may not set', () => {
    const sly = {
      ...values,
      id: hackathon,
      description: ' Правило 1.\n\nПравило 2. ',
      status: 'finished',
      school_id: team,
    }
    const parsed = hackathonSchema.parse({ ...sly, openRegistrationNow: true })
    expect(parsed).toMatchObject({ id: hackathon, description: 'Правило 1.\n\nПравило 2.', openRegistrationNow: true })
    expect(parsed).not.toHaveProperty('status')
    expect(parsed).not.toHaveProperty('school_id')
  })

  it('is for the school or for the showcase, never private', () => {
    expect(hackathonSchema.safeParse({ ...values, visibility: 'public' }).success).toBe(true)
    expect(hackathonSchema.safeParse({ ...values, visibility: 'private' }).success).toBe(false)
  })
})

describe('the small inputs', () => {
  it('moves the status forward, but never finishes: that gives out certificates (P7)', () => {
    const status = (value: string) => hackathonStatusSchema.safeParse({ hackathonId: hackathon, status: value }).success
    expect(['registration_open', 'in_progress', 'judging'].map(status)).toEqual([true, true, true])
    expect(['announced', 'finished', ''].map(status)).toEqual([false, false, false])
  })

  it('takes ids', () => {
    const ids = { hackathonId: hackathon, teamId: team }
    expect(registerSchema.parse(ids)).toEqual(ids)
    expect(materialsSchema.parse(ids)).toEqual(ids)
    expect(registerSchema.safeParse({ hackathonId: hackathon }).success).toBe(false)
    const sent = { ...ids, workId: team, version: '2026-12-26T10:00:00.123456+00:00', noSurnameConfirmed: true }
    expect(submitMaterialsSchema.safeParse(sent).success).toBe(true)
    expect(submitMaterialsSchema.safeParse({ ...sent, version: undefined }).success).toBe(false)
    expect(submitMaterialsSchema.safeParse({ ...sent, noSurnameConfirmed: undefined }).success).toBe(false)
    expect(hackathonIdSchema.safeParse({ id: hackathon }).success).toBe(true)
  })
})
