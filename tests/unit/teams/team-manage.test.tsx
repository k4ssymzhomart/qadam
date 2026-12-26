import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { TeamMember, TeamRole } from '@/features/teams/types'
import type { TeamState } from '@/features/teams/view'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

type Action = (input: unknown) => Promise<ActionResult>
const actions = {
  removeMember: vi.fn<Action>(),
  transferLead: vi.fn<Action>(),
  setRecruiting: vi.fn<Action>(),
  updateTeamRoles: vi.fn<Action>(),
}
vi.mock('@/features/teams/actions', () => actions)

const { TeamMembers } = await import('@/features/teams/components/team-members')
const { TeamRoles } = await import('@/features/teams/components/team-roles')
type Team = ComponentProps<typeof TeamRoles>['team']

const TEAM = '30000000-0000-4000-a000-000000000001'
const DESIGNER = '31000000-0000-4000-a000-000000000001'
const OWN = '31000000-0000-4000-a000-000000000002'
const OWNER_ID = '10000000-0000-4000-a000-000000000001'
const ARMAN = '10000000-0000-4000-a000-000000000002'
const OLGA = '10000000-0000-4000-a000-000000000003'
const UNREADABLE = '10000000-0000-4000-a000-000000000004'
const t = ru.teams

const by = (id: string) => screen.getByTestId(id)
const all = (id: string) => screen.queryAllByTestId(id)
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
const said = () => all('sheet-message').map(textOf)
const refused = (key: string, field?: string): ActionResult => ({ ok: false, error: { key, field } })
const withToasts = (ui: React.ReactElement) => (
  <ToastProvider>
    {ui}
    <Toaster />
  </ToastProvider>
)

beforeEach(() => {
  vi.clearAllMocks()
  for (const action of Object.values(actions)) action.mockResolvedValue({ ok: true, data: undefined })
})

describe('TeamMembers (P4-S12)', () => {
  const member = (id: string, name: string | null, over: Partial<TeamMember> = {}): TeamMember => ({
    id,
    name,
    avatar: null,
    grade: name && '10 класс',
    roleTitle: null,
    isLead: false,
    isOwner: false,
    isMe: false,
    ...over,
  })
  /** The owner, a designer, a second lead without a role, and an account the school does not confirm any more */
  const team = (me: string) =>
    [
      member(OWNER_ID, 'Дина С.', { isLead: true, isOwner: true }),
      member(ARMAN, 'Арман К.', { roleTitle: 'designer' }),
      member(OLGA, 'Ольга П.', { isLead: true }),
      member(UNREADABLE, null),
    ].map((one) => ({ ...one, isMe: one.id === me }))
  const list = (state: TeamState | null, me: string, frozen: boolean, members = team(me)) =>
    withToasts(<TeamMembers teamId={TEAM} members={members} state={state} frozen={frozen} />)
  const show = (state: TeamState | null, me = '', frozen = false) => {
    const { rerender } = renderWithIntl(list(state, me, frozen))
    return (members: TeamMember[]) => rerender(inIntl(list(state, me, frozen, members)))
  }
  const row = (id: string) => all('team-member').find((item) => item.dataset.id === id)!
  const inRow = (id: string, testId: string) => within(row(id)).queryByTestId(testId)
  const choose = async (id: string, item: string) => {
    await press(within(row(id)).getByTestId('member-menu'))
    await press(within(row(id)).getByTestId(item))
  }
  /** What the menu of each row offers */
  const offers = () =>
    [OWNER_ID, ARMAN, OLGA, UNREADABLE].map((id) => {
      if (!inRow(id, 'member-menu')) return ''
      fireEvent.click(within(row(id)).getByTestId('member-menu'))
      return ['member-hand-over', 'member-remove'].filter((item) => inRow(id, item)).join(' ')
    })

  it('shows names, classes and roles as the database gives them, and a word where it gives none', () => {
    show('member', ARMAN)
    expect(all('team-member').map(textOf)).toEqual([
      expect.stringMatching(/Дина С\.10 класс.*Лидер$/),
      expect.stringMatching(/Арман К\.10 класс · Дизайнер$/),
      expect.stringMatching(/Ольга П\.10 класс.*Лидер$/),
      expect.stringMatching(/Участник$/),
    ])
  })

  it.each<[string, TeamState | null, string, boolean, string[]]>([
    ['a stranger', 'apply', '', false, ['', '', '', '']],
    ['a member', 'member', ARMAN, false, ['', '', '', '']],
    ['nobody to lead it', null, OWNER_ID, false, ['', '', '', '']],
    ['a second lead', 'lead', OLGA, false, ['', 'member-remove', '', 'member-remove']],
    ['the owner', 'owner', OWNER_ID, false, ['', 'member-hand-over member-remove', 'member-hand-over member-remove', 'member-remove']], // prettier-ignore
    ['the owner after the start', 'owner', OWNER_ID, true, ['', 'member-hand-over', 'member-hand-over', '']],
    ['a second lead after the start', 'lead', OLGA, true, ['', '', '', '']],
  ])('%s: what the menus offer', (_, state, me, frozen, expected) => {
    show(state, me, frozen)
    expect(offers()).toEqual(expected)
  })

  it('tells the owner what comes before leaving; nobody else sees that line, and nobody after the start', () => {
    const { unmount } = renderWithIntl(list('owner', OWNER_ID, false))
    expect(textOf(by('team-owner-leave'))).toContain(ru.errors.owner_cannot_leave)
    expect(by('team-hand-over')).toBeTruthy()
    unmount()
    for (const [state, me, frozen] of [
      ['lead', OLGA, false],
      ['owner', OWNER_ID, true],
    ] as const) {
      const other = renderWithIntl(list(state, me, frozen))
      expect(all('team-owner-leave')).toEqual([])
      other.unmount()
    }
  })

  it('asks before removing, by name and with what happens to the role', async () => {
    const next = show('owner', OWNER_ID)
    await choose(ARMAN, 'member-remove')
    const sheet = textOf(by('member-remove-sheet'))
    expect(sheet).toContain('Убрать Арман К. из команды?')
    expect(sheet).toContain(t.removeBody)
    expect(actions.removeMember).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.removeMember.mock.calls).toEqual([[{ teamId: TEAM, userId: ARMAN }]])
    expect(textOf(by('toaster'))).toBe(t.removed)
    next(team(OWNER_ID).filter(({ id }) => id !== ARMAN))
    // The menu that opened the question has gone with its row
    await waitFor(() => expect(textOf(document.activeElement!)).toBe(t.members))
  })

  it('has its own words for somebody without a name and without a role', async () => {
    show('owner', OWNER_ID)
    await choose(UNREADABLE, 'member-remove')
    expect(textOf(by('member-remove-sheet'))).toContain(t.removeConfirmMember)
    expect(textOf(by('member-remove-sheet'))).toContain(t.newApplicationNeeded)
  })

  it('a refusal stays in the question', async () => {
    show('owner', OWNER_ID)
    await choose(ARMAN, 'member-remove')
    actions.removeMember.mockResolvedValueOnce(refused('errors.team_frozen'))
    await press('confirm-sheet-confirm')
    expect(said()).toEqual([ru.errors.team_frozen])
  })

  describe('HandOverSheet', () => {
    const options = () => all('hand-over-member') as HTMLInputElement[]
    const chosen = () => options().find((option) => option.checked)?.dataset.id

    it('offers everybody whose name can be read, and wants a choice', async () => {
      show('owner', OWNER_ID)
      await press('team-hand-over')
      expect(options().map((option) => option.dataset.id)).toEqual([ARMAN, OLGA])
      await press('hand-over-submit')
      expect(textOf(by('hand-over-sheet'))).toContain(t.errMember)
      expect(actions.transferLead).not.toHaveBeenCalled()
      await press(options()[1]!)
      expect(textOf(by('hand-over-sheet'))).not.toContain(t.errMember)
      await press('hand-over-submit')
      expect(actions.transferLead.mock.calls).toEqual([[{ teamId: TEAM, newOwnerId: OLGA }]])
      expect(textOf(by('toaster'))).toBe('Лидер теперь — Ольга П.')
    })

    it('starts with the person whose menu opened it', async () => {
      show('owner', OWNER_ID)
      await choose(ARMAN, 'member-hand-over')
      expect(chosen()).toBe(ARMAN)
    })

    it('somebody who left meanwhile is no longer chosen', async () => {
      const next = show('owner', OWNER_ID)
      await choose(ARMAN, 'member-hand-over')
      next(team(OWNER_ID).filter(({ id }) => id !== ARMAN))
      expect([options().length, chosen()]).toEqual([1, undefined])
      await press('hand-over-submit')
      expect(textOf(by('hand-over-sheet'))).toContain(t.errMember)
      expect(actions.transferLead).not.toHaveBeenCalled()
    })

    it('says so when there is nobody to take over', async () => {
      const next = show('owner', OWNER_ID)
      next(team(OWNER_ID).filter(({ id }) => id === OWNER_ID || id === UNREADABLE))
      await press('team-hand-over')
      expect(textOf(by('hand-over-sheet'))).toContain(t.handOverEmpty)
      expect(all('hand-over-submit')).toEqual([])
    })
  })
})

describe('TeamRoles (P4 §6)', () => {
  const role = (id: string, title: string, over: Partial<TeamRole> = {}): TeamRole => ({
    id,
    title,
    line: null,
    slots: 1,
    filled: 0,
    open: true,
    ...over,
  })
  const team = (over: Partial<Team> = {}): Team => ({
    id: TEAM,
    roles: [
      role(DESIGNER, 'designer', { filled: 1, open: false }),
      role(OWN, 'Звукорежиссёр', { slots: 3, filled: 1, line: 'Пишет подкаст' }),
    ],
    isRecruiting: true,
    acceptsApplications: true,
    ...over,
  })
  const section = (over: Partial<Team>, editable: boolean) =>
    withToasts(<TeamRoles team={team(over)} editable={editable} />)
  const show = (over: Partial<Team> = {}, editable = false) => {
    const { rerender } = renderWithIntl(section(over, editable))
    return (changed: Partial<Team>) => rerender(inIntl(section(changed, editable)))
  }
  const heading = () => within(by('team-roles')).getByRole('heading').textContent

  it('says how many places are free, and «Собрано» where none is', () => {
    show()
    expect(heading()).toBe(t.rolesTitle)
    expect(all('team-role').map(textOf)).toEqual(['ДизайнерСобрано', 'ЗвукорежиссёрПишет подкаст2 места'])
    expect(all('team-close')).toEqual([])
    expect(all('team-edit-roles')).toEqual([])
  })

  it('a team that takes nobody shows its roles without calling for people', () => {
    show({ isRecruiting: false, acceptsApplications: false })
    expect(heading()).toBe(t.rolesInTeam)
    expect(all('team-role').map(textOf)).toEqual(['ДизайнерСобрано', 'ЗвукорежиссёрПишет подкаст'])
  })

  it('without named roles: a word for the student, a shorter one for the lead, nothing when nobody is wanted', () => {
    const { unmount } = renderWithIntl(section({ roles: [] }, false))
    expect(textOf(by('team-roles'))).toContain(t.noRoles)
    unmount()
    const lead = renderWithIntl(section({ roles: [] }, true))
    expect(textOf(by('team-roles'))).toContain(t.anyRole)
    lead.unmount()
    renderWithIntl(section({ roles: [], isRecruiting: false, acceptsApplications: false }, false))
    expect(all('team-roles')).toEqual([])
  })

  it('closes the call and opens it again (P4-S9)', async () => {
    const next = show({}, true)
    await press('team-close')
    expect(actions.setRecruiting).toHaveBeenLastCalledWith({ teamId: TEAM, isRecruiting: false })
    expect(textOf(by('toaster'))).toBe(t.closed)
    next({ isRecruiting: false, acceptsApplications: false })
    expect(all('team-close')).toEqual([])
    await press('team-reopen')
    expect(actions.setRecruiting).toHaveBeenLastCalledWith({ teamId: TEAM, isRecruiting: true })
  })

  describe('RolesEditorSheet', () => {
    const open = async (over: Partial<Team> = {}) => {
      const next = show(over, true)
      await press('team-edit-roles')
      return next
    }
    const row = (i: number) => within(all('teamcall-row')[i]!)
    const saved = () => actions.updateTeamRoles.mock.calls.at(-1)?.[0]

    it('opens on the chips, not in a field: a phone would push its keyboard over the rows', async () => {
      await open()
      const first = by('team-roles-sheet').querySelector<HTMLElement>('[data-autofocus]')!
      // «Дизайнер» is taken and therefore fixed
      expect([first.tagName, first.dataset.testid]).toEqual(['BUTTON', 'teamcall-role-developer'])
    })

    it('a role with somebody in it stays, and its places do not go below the taken ones', async () => {
      await open()
      expect(row(0).queryByTestId('teamcall-role-remove')).toBeNull()
      expect((by('teamcall-role-designer') as HTMLButtonElement).disabled).toBe(true)
      const places = row(1).getByTestId('teamcall-role-slots') as HTMLInputElement
      expect([places.min, places.value]).toEqual(['1', '3'])
      expect(textOf(all('teamcall-row')[1]!)).toContain('Уже занято')
    })

    it('saves what was added, changed and taken away', async () => {
      await open({ roles: [role(DESIGNER, 'designer'), role(OWN, 'Звукорежиссёр', { line: 'Пишет подкаст' })] })
      await press(row(0).getByTestId('teamcall-role-remove'))
      await press('teamcall-role-developer')
      fireEvent.input(row(0).getByTestId('teamcall-role-line'), { target: { value: 'Монтирует' } })
      await press('team-roles-save')
      expect(saved()).toEqual({
        teamId: TEAM,
        roles: [
          { id: OWN, preset: null, title: 'Звукорежиссёр', slots: 1, line: 'Монтирует' },
          { preset: 'developer', title: '', slots: 1, line: '' },
        ],
        removeIds: [DESIGNER],
      })
      expect(textOf(by('toaster'))).toBe(ru.ui.saved)
    })

    it('an own role without a name is refused in its row', async () => {
      await open()
      await press('teamcall-role-custom')
      await press('team-roles-save')
      expect(row(2).getByTestId('teamcall-role-title').getAttribute('aria-invalid')).toBe('true')
      expect(actions.updateTeamRoles).not.toHaveBeenCalled()
    })

    it('somebody was accepted meanwhile: the reason stands under the chips and the rows follow', async () => {
      const free = [role(DESIGNER, 'designer', { slots: 2 })]
      const next = await open({ roles: free })
      actions.updateTeamRoles.mockResolvedValueOnce(refused('teams.slotsBelowFilled', 'roles'))
      await press('team-roles-save')
      next({ roles: [{ ...free[0]!, filled: 2, open: false }] })
      expect(textOf(by('team-roles-sheet'))).toContain(t.slotsBelowFilled)
      expect(row(0).queryByTestId('teamcall-role-remove')).toBeNull()
      // The marked chip is one that can hold the focus
      expect(by('teamcall-role-developer').dataset.invalid).toBe('true')
    })
  })
})
