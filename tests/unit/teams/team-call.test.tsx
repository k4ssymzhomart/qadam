import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TeamCallCard } from '@/components/teams/team-call-card'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { TeamCallItem } from '@/features/teams/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

type Answer = ActionResult<{ id: string }>
const actions = { createTeamCall: vi.fn<(input: unknown) => Promise<Answer>>() }
vi.mock('@/features/teams/actions', () => actions)

const { TeamCallSheet } = await import('@/features/teams/components/team-call-sheet')
const { RoleRows, roleErrorsAfter } = await import('@/features/teams/components/role-rows')
type RoleInput = Parameters<typeof RoleRows>[0]['roles'][number]

const t = ru.teams.sheet
const ok: Answer = { ok: true, data: { id: 't-1' } }
const n = (length: number) => 'я'.repeat(length)
const by = (id: string) => screen.getByTestId(id)
const all = (id: string) => screen.queryAllByTestId(id)
const press = async (id: string | HTMLElement) => {
  fireEvent.click(typeof id === 'string' ? by(id) : id)
  await act(async () => {})
}
const type = (field: HTMLElement, value: string) => fireEvent.input(field, { target: { value } })
const focused = () => document.activeElement

beforeEach(() => {
  vi.clearAllMocks()
  actions.createTeamCall.mockResolvedValue(ok)
})

describe('TeamCallCard (docs/02 §5.7.3)', () => {
  const team = (over: Partial<TeamCallItem> = {}): TeamCallItem => ({
    id: 't-1',
    href: '/teams/t-1',
    name: 'Eco Coders',
    roles: [
      { title: 'designer', places: 1 },
      { title: 'аналитик', places: 2 },
      { title: 'Инженер 3D', places: 1 },
    ],
    members: 4,
    max: 6,
    state: 'open',
    ...over,
  })
  const show = (over: Partial<TeamCallItem> = {}) => {
    renderWithIntl(<TeamCallCard team={team(over)} />)
    return by('team-call-card')
  }

  it('says whom the team looks for; the title leads to its page', () => {
    const card = show()
    expect([card.tagName, card.dataset.id]).toEqual(['ARTICLE', 't-1'])
    expect(within(card).getByRole('link', { name: 'Eco Coders' }).getAttribute('href')).toBe('/teams/t-1')
    expect(within(by('team-call-roles')).getAllByRole('listitem').map(textOf)).toEqual([
      'Дизайнер · 1',
      'Аналитик · 2',
      'Инженер 3D · 1',
    ])
    expect(textOf(card)).toContain('Команда ищет')
    expect(textOf(card)).toContain('4 из 6 участников')
    expect(within(card).queryByRole('button')).toBeNull() // an application starts with the choice of a role
  })

  it.each([
    ['applied', 'Заявка отправлена'],
    ['member', 'Ты в команде'],
    ['closed', 'Команда собрана'],
  ] as const)('%s: «%s»', (state, words) => {
    expect(textOf(show({ state }))).toMatch(new RegExp(`${words}$`))
  })

  it.each([
    ['a full team', { state: 'closed' }],
    ['my own team that takes nobody', { state: 'member', looking: false }],
  ] as const)('%s does not look for anybody', (_, over) => {
    const card = show({ ...over, roles: [] })
    expect(textOf(card)).toMatch(/^Команда\s*Eco Coders/)
    expect(textOf(card)).not.toContain('Команда ищет')
    expect(all('team-call-roles')).toEqual([])
  })
})

type SheetProps = Partial<Parameters<typeof TeamCallSheet>[0]>
function Page(props: SheetProps) {
  const [open, setOpen] = useState(false)
  return (
    <ToastProvider>
      <button type="button" data-testid="teamcall-open" onClick={() => setOpen(true)} />
      <TeamCallSheet context="work" {...props} open={open} onClose={() => setOpen(false)} />
      <Toaster />
    </ToastProvider>
  )
}
const open = async (props: SheetProps = {}) => {
  renderWithIntl(<Page {...props} />)
  await press('teamcall-open')
}

describe('TeamCallSheet (P4-S9)', () => {
  it('opens a call with a name and one role', async () => {
    await open()
    expect(focused()).toBe(by('teamcall-name'))
    type(by('teamcall-name'), 'Eco Coders')
    await press('teamcall-role-designer')
    await press('teamcall-submit')
    expect(actions.createTeamCall.mock.calls).toEqual([
      [
        {
          name: 'Eco Coders',
          about: '',
          roles: [{ preset: 'designer', title: '', slots: 1, line: '' }],
          workId: null,
          context: 'work',
        },
      ],
    ])
  })

  it('sends everything that was filled in', async () => {
    await open({ context: 'hackathon', workId: 'w-1', name: 'Команда · Smart City', about: 'Собираем команду' })
    expect(all('teamcall-work')).toEqual([]) // the work is known
    await press('teamcall-role-developer')
    fireEvent.click(within(by('teamcall-row')).getByRole('button', { name: ru.ui.increase }))
    type(by('teamcall-role-line'), 'Пишет бота')
    await press('teamcall-role-custom')
    type(by('teamcall-role-title'), 'Инженер 3D')
    await press('teamcall-submit')
    expect(actions.createTeamCall).toHaveBeenCalledWith({
      name: 'Команда · Smart City',
      about: 'Собираем команду',
      roles: [
        { preset: 'developer', title: '', slots: 2, line: 'Пишет бота' },
        { preset: null, title: 'Инженер 3D', slots: 1, line: '' },
      ],
      workId: 'w-1',
      context: 'hackathon',
    })
  })

  it('lets me choose one of my works, or none', async () => {
    await open({ works: [{ id: 'w-2', title: 'Бот расписания' }] })
    expect(textOf(by('teamcall-work'))).toBe(t.noWork)
    await press('teamcall-work')
    await press(screen.getByRole('radio', { name: 'Бот расписания' }))
    expect(textOf(by('teamcall-work'))).toBe('Бот расписания')
    type(by('teamcall-name'), 'Eco Coders')
    await press('teamcall-role-speaker')
    await press('teamcall-submit')
    expect(actions.createTeamCall.mock.calls[0]![0]).toMatchObject({ workId: 'w-2' })
  })

  it('says what is missing under the fields and starts at the first one', async () => {
    await open()
    await press('teamcall-submit')
    expect(screen.getByText(t.errName)).not.toBeNull()
    expect(screen.getByText(t.needRole)).not.toBeNull()
    expect(focused()).toBe(by('teamcall-name'))

    type(by('teamcall-name'), 'Eco Coders')
    expect(screen.queryByText(t.errName)).toBeNull()
    await press('teamcall-submit')
    expect(focused()).toBe(by('teamcall-role-designer'))
    expect(actions.createTeamCall).not.toHaveBeenCalled()

    await press('teamcall-role-designer')
    expect(screen.queryByText(t.needRole)).toBeNull()
  })

  it('leads to the row that is wrong and keeps the other messages while it is put right', async () => {
    await open({ name: 'Eco Coders' })
    await press('teamcall-role-designer')
    for (const title of [n(31), 'я']) {
      await press('teamcall-role-custom')
      type(all('teamcall-role-title').at(-1)!, title)
    }
    await press('teamcall-submit')
    const [first, second] = all('teamcall-role-title')
    expect(screen.getAllByText(t.errRole)).toHaveLength(2)
    expect(focused()).toBe(first)

    type(first!, 'Инженер')
    expect(screen.getAllByText(t.errRole)).toHaveLength(1)
    expect(second!.getAttribute('aria-invalid')).toBe('true')
    expect(actions.createTeamCall).not.toHaveBeenCalled()
  })

  it('shows a refusal in the open sheet and keeps what was typed', async () => {
    actions.createTeamCall.mockResolvedValue({ ok: false, error: { key: 'projects.builder.teamNoAnonymous' } })
    await open({ name: 'Eco Coders' })
    await press('teamcall-role-editor')
    type(by('teamcall-role-line'), 'Монтирует ролик')
    await press('teamcall-submit')
    expect(within(by('teamcall-sheet')).getByRole('alert').textContent).toBe(ru.projects.builder.teamNoAnonymous)
    expect((by('teamcall-name') as HTMLInputElement).value).toBe('Eco Coders')
    expect((by('teamcall-role-line') as HTMLInputElement).value).toBe('Монтирует ролик')
  })

  it('puts a refusal that names a field under it', async () => {
    actions.createTeamCall.mockResolvedValue({
      ok: false,
      error: { key: 'teams.sheet.errLine', field: 'roles.0.line' },
    })
    await open({ name: 'Eco Coders' })
    await press('teamcall-role-editor')
    await press('teamcall-submit')
    expect(by('teamcall-role-line').getAttribute('aria-invalid')).toBe('true')
    await waitFor(() => expect(focused()).toBe(by('teamcall-role-line')))
    expect(within(by('teamcall-sheet')).queryByRole('alert')).toBeNull()
  })

  it('says it above the button when the field is not here', async () => {
    actions.createTeamCall.mockResolvedValue({ ok: false, error: { key: 'errors.forbidden', field: 'workId' } })
    await open({ name: 'Eco Coders', workId: 'w-1' })
    await press('teamcall-role-editor')
    await press('teamcall-submit')
    expect(within(by('teamcall-sheet')).getByRole('alert').textContent).toBe(ru.errors.forbidden)
  })

  it('cuts a name that is too long for a team and starts again after it was closed', async () => {
    await open({ name: `${n(79)}  ${n(40)}` })
    const name = () => (by('teamcall-name') as HTMLInputElement).value
    expect(name()).toBe(n(79))
    type(by('teamcall-name'), 'Другое')
    await press('teamcall-role-editor')
    await press(screen.getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(name()).toBe(n(79))) // `close` is a queued event
    await press('teamcall-open')
    expect(name()).toBe(n(79))
    expect(all('teamcall-row')).toEqual([])
  })
})

function Rows({ start = [], locked }: { start?: RoleInput[]; locked?: Record<string, number> }) {
  const [roles, setRoles] = useState<RoleInput[]>(start)
  return <RoleRows roles={roles} onChange={setRoles} locked={locked} />
}
const pressed = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map(textOf)

describe('RoleRows', () => {
  it('a chip adds a role and takes it away again; the focus goes with it', async () => {
    renderWithIntl(<Rows />)
    await press('teamcall-role-designer')
    expect(pressed()).toEqual(['Дизайнер'])
    expect(focused()).toBe(screen.getByRole('group', { name: 'Дизайнер' }))

    await press('teamcall-role-custom')
    expect(focused()).toBe(by('teamcall-role-title'))
    await press(screen.getByRole('button', { name: 'Убрать роль: Своя роль' }))
    expect(focused()).toBe(by('teamcall-role-custom'))

    await press('teamcall-role-designer')
    expect(all('teamcall-row')).toEqual([])
    expect(pressed()).toEqual([])
    expect(focused()).toBe(by('teamcall-role-designer'))
  })

  it('takes away the row that was meant', async () => {
    renderWithIntl(<Rows />)
    for (const title of ['Первая', 'Вторая', 'Третья']) {
      await press('teamcall-role-custom')
      type(all('teamcall-role-title').at(-1)!, title)
    }
    await press(screen.getByRole('button', { name: 'Убрать роль: Вторая' }))
    expect(all('teamcall-role-title').map((field) => (field as HTMLInputElement).value)).toEqual(['Первая', 'Третья'])
  })

  it('has room for six roles and says so', async () => {
    renderWithIntl(<Rows />)
    for (let i = 0; i < 6; i++) await press('teamcall-role-custom')
    expect(screen.getByText('Не больше 6 ролей.')).not.toBeNull()
    expect((by('teamcall-role-custom') as HTMLButtonElement).disabled).toBe(true)
    expect((by('teamcall-role-speaker') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(all('teamcall-role-remove')[0]!)
    expect((by('teamcall-role-speaker') as HTMLButtonElement).disabled).toBe(false)
    expect(focused()).toBe(by('teamcall-role-custom'))
  })

  it('has one to three places in a role', async () => {
    renderWithIntl(<Rows />)
    await press('teamcall-role-analyst')
    const slots = by('teamcall-role-slots') as HTMLInputElement
    expect([slots.min, slots.max, slots.value]).toEqual(['1', '3', '1'])
  })

  it('keeps a role that somebody has, with at least their places', () => {
    const start: RoleInput[] = [
      { id: 'r-1', preset: 'designer', title: 'дизайнер', slots: 2, line: 'Рисует' },
      { id: 'r-2', preset: null, title: 'Инженер 3D', slots: 1, line: '' },
    ]
    renderWithIntl(<Rows start={start} locked={{ 'r-1': 2, 'r-2': 0 }} />)
    expect(all('teamcall-role-remove').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Убрать роль: Инженер 3D',
    ])
    expect((by('teamcall-role-designer') as HTMLButtonElement).disabled).toBe(true)
    expect((all('teamcall-role-slots')[0] as HTMLInputElement).min).toBe('2')
    expect(screen.getByText('Уже занято мест: 2')).not.toBeNull()
  })
})

describe('where the keyboard goes when something is wrong with the whole list', () => {
  const wrong = { roles: { key: 'teams.slotsBelowFilled' } }
  const marked = () =>
    all('teamcall-role-designer')
      .concat(all('teamcall-role-developer'))
      .filter((chip) => chip.dataset.invalid)
  const designer: RoleInput = { id: 'r-1', preset: 'designer', title: 'designer', slots: 1, line: '' }

  it('to the first chip', () => {
    renderWithIntl(<RoleRows roles={[]} onChange={() => {}} errors={wrong} />)
    expect(marked()).toEqual([by('teamcall-role-designer')])
  })
  it('never to a chip that is fixed', () => {
    renderWithIntl(<RoleRows roles={[designer]} onChange={() => {}} errors={wrong} locked={{ 'r-1': 2 }} />)
    expect((by('teamcall-role-designer') as HTMLButtonElement).disabled).toBe(true)
    expect(marked()).toEqual([by('teamcall-role-developer')])
  })
})

describe('roleErrorsAfter', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((title): RoleInput => ({ preset: null, title, slots: 1, line: '' })) as [
    RoleInput,
    RoleInput,
    RoleInput,
  ]
  const wrong = { name: { key: 'n' }, roles: { key: 'r' }, 'roles.0.title': { key: '0' }, 'roles.1.line': { key: '1' } }

  it('drops the message of an edited row and the one of the whole list', () => {
    expect(roleErrorsAfter(wrong, [a, b], [a, { ...b, title: 'x' }])).toEqual({
      name: { key: 'n' },
      'roles.0.title': { key: '0' },
    })
  })
  it('drops the messages of rows that have moved, keeps them when one was added below', () => {
    expect(Object.keys(roleErrorsAfter(wrong, [a, b, c], [b, c]))).toEqual(['name'])
    expect(Object.keys(roleErrorsAfter(wrong, [a, b], [a, b, c]))).toEqual(['name', 'roles.0.title', 'roles.1.line'])
  })
})
