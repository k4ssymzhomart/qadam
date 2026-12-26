import { describe, expect, it } from 'vitest'
import {
  applicationIdSchema,
  applySchema,
  checkTeamCall,
  decideSchema,
  memberSchema,
  recruitingSchema,
  teamCallSchema,
  teamIdSchema,
  teamRolesSchema,
  transferSchema,
  type RoleInput,
} from '@/features/teams/schemas'
import { fieldErrors } from '@/features/works/field-errors'

const team = '30000000-0000-4000-a000-000000000001'
const role = '31000000-0000-4000-a000-000000000001'
const n = (length: number) => 'я'.repeat(length)

const designer: RoleInput = { preset: 'designer', title: '', slots: 1, line: '' }
const custom = (title: string): RoleInput => ({ preset: null, title, slots: 2, line: ' Собирает   корпус ' })
const call = { name: 'Eco Coders', about: '', roles: [designer], context: 'work' as const }

const refused = (change: Record<string, unknown>) => {
  const result = teamCallSchema.safeParse({ ...call, ...change })
  if (result.success) return {}
  return Object.fromEntries(Object.entries(fieldErrors(result.error)).map(([field, e]) => [field, e!.key]))
}

describe('teamCallSchema', () => {
  it('stores the key of a preset and the words of a role of its own', () => {
    expect(teamCallSchema.parse({ ...call, roles: [designer, custom('  Инженер   3D ')], workId: null })).toEqual({
      name: 'Eco Coders',
      about: null,
      roles: [
        { title: 'designer', slots: 1, line: null },
        { title: 'Инженер 3D', slots: 2, line: 'Собирает корпус' },
      ],
      context: 'work',
    })
  })

  it('takes the short form of the contract', () => {
    const roles = [
      { preset: 'editor', slots: 1 },
      { title: 'Паяльщик', slots: 3 },
    ]
    expect(teamCallSchema.parse({ name: 'Команда', roles, workId: team, context: 'hackathon' })).toMatchObject({
      about: null,
      workId: team,
      roles: [
        { title: 'editor', slots: 1, line: null },
        { title: 'Паяльщик', slots: 3, line: null },
      ],
    })
  })

  it('wants a name of 2 to 80 characters', () => {
    expect([1, 2, 80, 81].map((length) => refused({ name: n(length) }))).toEqual([
      { name: 'teams.sheet.errName' },
      {},
      {},
      { name: 'teams.sheet.errName' },
    ])
    expect(refused({ name: '  я  ' })).toEqual({ name: 'teams.sheet.errName' })
  })

  it('wants 1 to 6 roles', () => {
    expect(refused({ roles: [] })).toEqual({ roles: 'teams.sheet.needRole' })
    expect(refused({ roles: Array(6).fill(designer) })).toEqual({})
    expect(refused({ roles: Array(7).fill(designer) })).toEqual({ roles: 'teams.sheet.rolesMax' })
  })

  it('names the row that is wrong', () => {
    expect(refused({ roles: [designer, custom(' '), custom(n(31)), { ...designer, line: n(121) }] })).toEqual({
      'roles.1.title': 'teams.sheet.errRole',
      'roles.2.title': 'teams.sheet.errRole',
      'roles.3.line': 'teams.sheet.errLine',
    })
    expect(refused({ roles: [custom(n(30)), custom('3D')] })).toEqual({})
  })

  it('has 1 to 3 places in a role', () => {
    const slots = (count: number) => refused({ roles: [{ ...designer, slots: count }] })
    expect([slots(1), slots(3)]).toEqual([{}, {}])
    for (const wrong of [0, 4, 1.5]) expect(slots(wrong)).toEqual({ 'roles.0.slots': 'errors.invalid_input' })
  })

  it('refuses a preset that does not exist and a text without end', () => {
    expect(refused({ roles: [{ ...designer, preset: 'hacker' }] })).toEqual({
      'roles.0.preset': 'errors.invalid_input',
    })
    expect(refused({ about: n(2001) })).toEqual({ about: 'teams.sheet.errAbout' })
    expect(refused({ context: 'party' })).toEqual({ context: 'errors.invalid_input' })
  })

  it('answers the same in the browser', () => {
    expect(checkTeamCall({ name: '', about: '', roles: [] })).toEqual({
      name: { key: 'teams.sheet.errName' },
      roles: { key: 'teams.sheet.needRole' },
    })
    expect(checkTeamCall(call)).toEqual({})
  })
})

describe('teamRolesSchema', () => {
  it('keeps the ids of the roles that are there already', () => {
    const roles = [{ ...designer, id: role }, custom('Инженер')]
    expect(teamRolesSchema.parse({ teamId: team, roles, removeIds: [] })).toEqual({
      teamId: team,
      roles: [
        { id: role, title: 'designer', slots: 1, line: null },
        { title: 'Инженер', slots: 2, line: 'Собирает корпус' },
      ],
      removeIds: [],
    })
    expect(teamRolesSchema.parse({ teamId: team, roles }).removeIds).toEqual([])
  })

  it('may take the last role away: the team then looks for anybody', () => {
    expect(teamRolesSchema.safeParse({ teamId: team, roles: [], removeIds: [role] }).success).toBe(true)
  })

  it('checks the rows like a new call', () => {
    const result = teamRolesSchema.safeParse({ teamId: team, roles: [custom('я')], removeIds: [] })
    expect(fieldErrors(result.error!)).toEqual({ 'roles.0.title': { key: 'teams.sheet.errRole' } })
    expect(teamRolesSchema.safeParse({ teamId: team, roles: Array(7).fill(designer) }).success).toBe(false)
  })
})

describe('applySchema', () => {
  it('takes a role and a few words, or neither', () => {
    expect(applySchema.parse({ teamId: team, teamRoleId: role, message: ' Рисую в Figma ' })).toEqual({
      teamId: team,
      teamRoleId: role,
      message: 'Рисую в Figma',
    })
    expect(applySchema.parse({ teamId: team, teamRoleId: null, message: '' })).toEqual({ teamId: team, message: null })
    expect(applySchema.parse({ teamId: team })).toEqual({ teamId: team, message: null })
  })

  it('puts the words about contacts under the message', () => {
    const { error } = applySchema.safeParse({ teamId: team, message: 'Пишите мне: test@example.com' })
    expect(fieldErrors(error!)).toEqual({ message: { key: 'teams.noContacts' } })
  })
})

describe('the small inputs', () => {
  it('takes ids and switches', () => {
    expect(teamIdSchema.safeParse({ teamId: team }).success).toBe(true)
    expect(teamIdSchema.safeParse({ teamId: '1' }).success).toBe(false)
    expect(recruitingSchema.parse({ teamId: team, isRecruiting: false })).toEqual({ teamId: team, isRecruiting: false })
    expect(applicationIdSchema.safeParse({ applicationId: role }).success).toBe(true)
    expect(decideSchema.parse({ applicationId: role, accept: true })).toEqual({ applicationId: role, accept: true })
    expect(decideSchema.safeParse({ applicationId: role }).success).toBe(false)
    expect(memberSchema.safeParse({ teamId: team, userId: role }).success).toBe(true)
    expect(transferSchema.safeParse({ teamId: team, newOwnerId: role }).success).toBe(true)
    expect(transferSchema.safeParse({ teamId: team }).success).toBe(false)
  })
})
