import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { TeamApplication, TeamMember, TeamRole } from '@/features/teams/types'
import type { TeamState } from '@/features/teams/view'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

type Action = (input: unknown) => Promise<ActionResult>
const actions = {
  applyToTeam: vi.fn<Action>(),
  withdrawApplication: vi.fn<Action>(),
  decideApplication: vi.fn<Action>(),
  leaveTeam: vi.fn<Action>(),
}
vi.mock('@/features/teams/actions', () => actions)

const { TeamPanel } = await import('@/features/teams/components/team-panel')
type Team = ComponentProps<typeof TeamPanel>['team']

const TEAM = '30000000-0000-4000-a000-000000000001'
const DESIGNER = '31000000-0000-4000-a000-000000000001'
const DEVELOPER = '31000000-0000-4000-a000-000000000002'
const t = ru.teams

const member = (id: string, name: string | null, over: Partial<TeamMember> = {}): TeamMember => ({
  id,
  name,
  avatar: null,
  grade: '10 класс',
  roleTitle: null,
  isLead: false,
  isOwner: false,
  isMe: false,
  ...over,
})
const role = (id: string, title: string, over: Partial<TeamRole> = {}): TeamRole => ({
  id,
  title,
  line: null,
  slots: 1,
  filled: 0,
  open: true,
  ...over,
})
const application = (id: string, name: string | null, over: Partial<TeamApplication> = {}): TeamApplication => ({
  id,
  name,
  avatar: null,
  grade: '9 класс',
  roleTitle: 'designer',
  blocked: null,
  message: 'Рисую в Figma',
  sentAt: '5 минут назад',
  ...over,
})
const team = (over: Partial<Team> = {}): Team => ({
  id: TEAM,
  members: [member('u-1', 'Дина С.', { isLead: true, isOwner: true }), member('u-2', null)],
  max: 4,
  roles: [role(DESIGNER, 'designer', { line: 'Рисует' }), role(DEVELOPER, 'developer')],
  acceptsApplications: true,
  frozen: false,
  application: null,
  applications: [],
  ...over,
})

const page = (over: Partial<Team>, state: TeamState | null) => (
  <ToastProvider>
    <TeamPanel team={team(over)} state={state} />
    <Toaster />
  </ToastProvider>
)
const show = (state: TeamState | null, over: Partial<Team> = {}) => {
  const { rerender } = renderWithIntl(page(over, state))
  return (next: TeamState | null, changed: Partial<Team> = {}) => rerender(inIntl(page(changed, next)))
}
const by = (id: string) => screen.getByTestId(id)
const all = (id: string) => screen.queryAllByTestId(id)
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
const type = (value: string) => fireEvent.input(by('apply-message'), { target: { value } })
const said = () => all('sheet-message').map(textOf)
const refused = (key: string, field?: string): ActionResult => ({ ok: false, error: { key, field } })

const BUTTONS = ['team-apply', 'team-withdraw', 'team-applications', 'team-leave']
const buttons = () => BUTTONS.filter((id) => all(id).length > 0)

beforeEach(() => {
  vi.clearAllMocks()
  for (const action of Object.values(actions)) action.mockResolvedValue({ ok: true, data: undefined })
})

describe('TeamPanel (docs/02 §7.12)', () => {
  it.each<[TeamState | null, Partial<Team>, string[], string | null]>([
    ['apply', {}, ['team-apply'], null],
    ['limit', {}, ['team-apply'], null],
    ['pending', { application: { id: 'a-1', status: 'pending' } }, ['team-withdraw'], 'Заявка отправлена'],
    ['declined', { application: { id: 'a-1', status: 'declined' } }, [], 'Не в этот раз'],
    ['closed', { acceptsApplications: false }, [], null],
    ['member', {}, ['team-leave'], 'Ты в команде'],
    ['lead', {}, ['team-applications', 'team-leave'], null],
    ['owner', {}, ['team-applications'], null], // hands the team over first (P4-S12)
    [null, {}, [], null],
  ])('%s: what can be pressed and which pill stands there', (state, over, shown, pill) => {
    show(state, over)
    expect(buttons()).toEqual(shown)
    expect(all('team-status').map(textOf)).toEqual(pill ? [pill] : [])
    expect(all('team-full').map(textOf)).toEqual(over.acceptsApplications === false ? ['Команда собрана'] : [])
    expect(textOf(by('team-panel'))).toContain('2 из 4 участников')
  })

  it('explains the limit at a button that does nothing', async () => {
    show('limit')
    const button = by('team-apply')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(button.getAttribute('aria-describedby')!)!.textContent).toBe(t.limit)
    await press(button)
    expect(all('apply-sheet')).toEqual([])
  })

  it('after the start of the hackathon only waiting applications can be answered', () => {
    const over = { frozen: true, acceptsApplications: false }
    const next = show('member', over)
    expect(textOf(by('team-frozen'))).toBe(t.frozen)
    expect(buttons()).toEqual([])
    next('owner', over)
    expect(buttons()).toEqual([])
    next('owner', { ...over, applications: [application('a-1', 'Арман К.')] })
    expect(buttons()).toEqual(['team-applications'])
  })

  it('withdraws, and the keyboard goes on from the button that comes instead', async () => {
    const next = show('pending', { application: { id: 'a-1', status: 'pending' } })
    by('team-withdraw').focus()
    await press('team-withdraw')
    expect(actions.withdrawApplication.mock.calls).toEqual([[{ applicationId: 'a-1' }]])
    expect(textOf(by('toaster'))).toBe(t.status.withdrawn)
    next('apply')
    expect(document.activeElement).toBe(by('team-apply'))
  })

  it('asks before leaving, and speaks of a role only to who has one', async () => {
    const next = show('member', { members: [member('u-2', 'Арман К.', { isMe: true, roleTitle: 'designer' })] })
    await press('team-leave')
    expect(textOf(by('team-leave-sheet'))).toContain(t.leaveConfirmBody)
    next('member', { members: [member('u-2', 'Арман К.', { isMe: true })] })
    expect(textOf(by('team-leave-sheet'))).toContain(t.newApplicationNeeded)
    expect(actions.leaveTeam).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.leaveTeam.mock.calls).toEqual([[{ teamId: TEAM }]])
  })
})

describe('ApplySheet (P4-S10)', () => {
  const chosen = () => all('apply-role').filter((option) => (option as HTMLInputElement).checked)

  it('sends the role and the words', async () => {
    show('apply')
    await press('team-apply')
    expect(all('apply-role').map((option) => option.dataset.id)).toEqual([DESIGNER, DEVELOPER])
    expect(chosen()).toEqual([])
    await press(all('apply-role')[1]!)
    type('Пишу на Python')
    await press('apply-submit')
    expect(actions.applyToTeam.mock.calls).toEqual([
      [{ teamId: TEAM, teamRoleId: DEVELOPER, message: 'Пишу на Python' }],
    ])
  })

  it('wants a role where roles are open, and starts with the only one', async () => {
    const next = show('apply')
    await press('team-apply')
    await press('apply-submit')
    expect(textOf(by('apply-sheet'))).toContain(t.errRole)
    expect(all('apply-role')[0]!.dataset.invalid).toBe('true')
    expect(actions.applyToTeam).not.toHaveBeenCalled()

    // Meanwhile somebody became the developer: the list follows, nothing is chosen behind the student's back
    next('apply', { roles: [role(DESIGNER, 'designer'), role(DEVELOPER, 'developer', { filled: 1, open: false })] })
    expect([all('apply-role').length, chosen().length]).toEqual([1, 0])
  })

  it('has the only open role chosen, and needs none where the team names none', async () => {
    show('apply', { roles: [role(DESIGNER, 'designer')] })
    await press('team-apply')
    expect(chosen().length).toBe(1)
  })
  it('says so when the team names no roles', async () => {
    show('apply', { roles: [] })
    await press('team-apply')
    expect(textOf(by('apply-sheet'))).toContain(t.noRoles)
    await press('apply-submit')
    expect(actions.applyToTeam).toHaveBeenCalledWith({ teamId: TEAM, teamRoleId: null, message: '' })
  })

  it.each(['test@example.com', 'www.site.kz', 't.me/arman', 'мой сайт example.com', '+7 701 123 45 67'])(
    'refuses «%s» at the field before anything is sent; the words stay',
    async (words) => {
      show('apply', { roles: [] })
      await press('team-apply')
      type(words)
      await press('apply-submit')
      const field = by('apply-message') as HTMLTextAreaElement
      expect(field.getAttribute('aria-invalid')).toBe('true')
      expect(textOf(by('apply-sheet'))).toContain(t.noContacts)
      expect(field.value).toBe(words)
      expect(actions.applyToTeam).not.toHaveBeenCalled()
      type('Рисую')
      expect(textOf(by('apply-sheet'))).not.toContain(t.noContacts)
    },
  )

  it('a refusal of the database about the words stands at the field, any other above the button; both keep them', async () => {
    const next = show('apply', { roles: [] })
    await press('team-apply')
    type('Рисую')
    actions.applyToTeam.mockResolvedValueOnce(refused('teams.noContacts', 'message'))
    await press('apply-submit')
    expect([by('apply-message').getAttribute('aria-invalid'), said()]).toEqual(['true', []])

    actions.applyToTeam.mockResolvedValueOnce(refused('errors.team_not_recruiting'))
    await press('apply-submit')
    expect(said()).toEqual([ru.errors.team_not_recruiting])
    next('closed', { roles: [], acceptsApplications: false }) // what the page reads then
    expect((by('apply-message') as HTMLTextAreaElement).value).toBe('Рисую')
  })
})

describe('ApplicationsSheet (P4-S11)', () => {
  const open = async (applications: TeamApplication[], over: Partial<Team> = {}) => {
    const next = show('owner', { applications, ...over })
    await press('team-applications')
    return (left: TeamApplication[]) => next('owner', { ...over, applications: left })
  }
  const row = (id: string) => all('application-row').find((item) => item.dataset.id === id)!
  const title = () => within(by('applications-sheet')).getByRole('heading', { level: 2 })
  const one = application('a-1', 'Арман К.')
  const two = application('a-2', 'Ольга П.', { roleTitle: null, message: null, grade: null })

  it('shows who, for what and when; the button counts them', async () => {
    await open([one, two])
    expect(textOf(by('team-applications'))).toBe('Заявки (2)')
    expect(textOf(row('a-1'))).toContain('Арман К.9 класс · 5 минут назадДизайнерРисую в Figma')
    expect(textOf(row('a-2'))).toContain('Ольга П.5 минут назадлюбая роль')
  })

  it('accepts and declines one after another; the title counts what is left and holds the focus', async () => {
    const left = await open([one, two])
    await press(within(row('a-1')).getByTestId('application-accept'))
    expect(said()).toEqual(['Арман К. в команде'])
    ;(document.activeElement as HTMLElement).blur()
    left([two])
    expect(textOf(title())).toBe('Заявки (1)')
    expect(document.activeElement).toBe(title())
    await press(within(row('a-2')).getByTestId('application-decline'))
    left([])
    expect(textOf(by('applications-sheet'))).toContain(t.applicationsEmpty)
    expect(actions.decideApplication.mock.calls).toEqual([
      [{ applicationId: 'a-1', accept: true }],
      [{ applicationId: 'a-2', accept: false }],
    ])
  })

  it('an answer that came too late is said here, over the list as it is now', async () => {
    const left = await open([one, two])
    actions.decideApplication.mockResolvedValueOnce(refused('errors.application_not_found'))
    await press(within(row('a-1')).getByTestId('application-accept'))
    left([two])
    expect(said()).toEqual([ru.errors.application_not_found])
    expect(all('application-row').length).toBe(1)
  })

  it.each(['role_full', 'team_full', 'application_not_found'] as const)(
    '%s: only a decline is left',
    async (blocked) => {
      await open([application('a-1', blocked === 'application_not_found' ? null : 'Арман К.', { blocked })])
      expect(textOf(row('a-1'))).toContain(ru.errors[blocked])
      expect(all('application-accept')).toEqual([])
      expect(all('application-decline').length).toBe(1)
    },
  )

  it('after the start of the hackathon the reason stands there once', async () => {
    await open([one, application('a-2', 'Ольга П.', { blocked: 'role_full' })], {
      frozen: true,
      acceptsApplications: false,
    })
    expect(textOf(by('applications-sheet')).split(t.frozen).length).toBe(2)
    expect(textOf(by('applications-sheet'))).not.toContain(ru.errors.role_full)
    expect([all('application-accept').length, all('application-decline').length]).toEqual([0, 2])
  })
})
