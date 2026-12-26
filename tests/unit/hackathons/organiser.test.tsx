import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type { setHackathonStatus as SetStatus } from '@/features/hackathons/actions'
import type { HackathonStatus, OrganiserTeam } from '@/features/hackathons/types'
import type { getWorkFileUrl as GetUrl } from '@/features/works/actions'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// The organiser's panel (P4-S16): the teams with what they have handed in, and one step forward at a time.
const setHackathonStatus = vi.fn<typeof SetStatus>()
const getWorkFileUrl = vi.fn<typeof GetUrl>()
const saveFile = vi.fn<(url: string) => void>()
vi.mock('@/features/hackathons/actions', () => ({ setHackathonStatus }))
vi.mock('@/features/works/actions', () => ({ getWorkFileUrl }))
vi.mock('@/components/works/save-file', () => ({ saveFile }))
const { OrganiserPanel } = await import('@/features/hackathons/components/organiser-panel')
const { OrganiserActions } = await import('@/features/hackathons/components/organiser-actions')

const t = ru.hackathons
const o = ru.hackathons.organiser
const by = <E extends HTMLElement = HTMLElement>(id: string) => screen.getByTestId<E>(id)
const all = (id: string) => screen.queryAllByTestId(id)
const has = (id: string) => all(id).length > 0
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
const toasts = () => all('toast').concat(all('sheet-message')).map(textOf)

beforeEach(() => vi.resetAllMocks())

const team = (id: string, change: Partial<OrganiserTeam> = {}): OrganiserTeam =>
  ({
    id,
    name: `Команда ${id}`,
    // Whom the school does not confirm any more has no name here, and does not count
    members: [
      { name: 'Аружан С.', grade: '10 класс' },
      { name: 'Мирас К.', grade: '9 класс' },
      { name: null, grade: null },
    ],
    size: 2,
    registeredAt: '11 дек., 12:00',
    submittedAt: null,
    belowMin: false,
    submission: null,
    ...change,
  }) as OrganiserTeam
const sent = team('eco', {
  submittedAt: '20 дек., 17:42',
  submission: {
    workId: 'w-1',
    description: 'Датчик пыли и карта города',
    links: [{ url: 'https://github.com/eco/air', label: 'github.com', kind: 'repo' }],
    files: [
      { id: 'f-1', position: 1, name: 'Отчёт Сапаровой.pdf', kind: 'pdf', sizeLabel: '2,4 МБ', thumbUrl: null },
      { id: 'f-2', position: 2, name: 'Стенд.jpg', kind: 'image', sizeLabel: '1 МБ', thumbUrl: null },
    ],
  } as OrganiserTeam['submission'],
})

describe('OrganiserPanel', () => {
  const show = (teams: OrganiserTeam[], status: HackathonStatus = 'in_progress') =>
    renderWithIntl(
      <ToastProvider>
        <OrganiserPanel view={{ teams, next: null }} status={status} minTeamSize={2} />
        <Toaster />
      </ToastProvider>,
    )

  it('lists the teams with their people, also one who has no name any more', () => {
    const members = [
      { name: 'Томирис А.', grade: '11 класс' },
      { name: null, grade: null },
    ]
    show([sent, team('one', { members, size: 1, belowMin: true })])
    expect(textOf(by('organiser-panel'))).toContain('Команды (2)')
    const [first, second] = all('organiser-team')
    expect([first!.dataset.id, first!.dataset.submitted]).toEqual(['eco', 'true'])
    expect(textOf(first)).toContain('Аружан С.10 класс')
    expect(textOf(first)).toContain(ru.teams.member)
    expect(textOf(first)).toContain('Регистрация 11 дек., 12:00')
    expect(textOf(within(first!).getByTestId('organiser-submitted'))).toBe('Сдано 20 дек., 17:42')
    expect(within(first!).queryByTestId('organiser-below-min')).toBeNull()
    expect(second!.dataset.submitted).toBe('false')
    expect(textOf(within(second!).getByTestId('organiser-below-min'))).toBe('Меньше минимума: 1 из 2')
  })

  it('misses materials only once they are expected', () => {
    const { unmount } = show([team('eco')], 'registration_open')
    expect(screen.queryByText(o.notSubmitted)).toBeNull()
    unmount()
    show([team('eco')], 'judging')
    expect(screen.queryByText(o.notSubmitted)).not.toBeNull()
  })

  it('says that a work is gone, and that the team has handed in all the same', () => {
    show([team('eco', { submittedAt: '20 дек., 17:42' }), sent, team('two')])
    const [gone, there, waiting] = all('organiser-team').map((row) => within(row))
    expect(textOf(gone!.getByTestId('organiser-submitted'))).toBe('Сдано 20 дек., 17:42')
    expect(textOf(gone!.getByTestId('organiser-work-gone'))).toBe(o.workGone)
    for (const row of [there, waiting]) expect(row!.queryByTestId('organiser-work-gone')).toBeNull()
  })

  it('says that there is nobody yet', () => {
    show([])
    expect(textOf(by('organiser-panel'))).toContain(o.noTeams)
  })

  it('saves each file by itself under its own name, and opens a link elsewhere', async () => {
    getWorkFileUrl.mockResolvedValue({ ok: true, data: { url: 'https://files.test/f-2?token=1' } } as never)
    show([sent])
    const rows = all('organiser-download')
    expect(rows.map((row) => row.dataset.id)).toEqual(['f-1', 'f-2'])
    expect(textOf(rows[0])).toContain('Отчёт Сапаровой.pdf')
    await press(within(rows[1]!).getAllByRole('button')[0]!)
    expect(getWorkFileUrl.mock.calls).toEqual([[{ workId: 'w-1', fileId: 'f-2', download: true }]])
    expect(saveFile.mock.calls).toEqual([['https://files.test/f-2?token=1']])

    const link = within(by('organiser-link')).getByRole('link')
    expect(link.getAttribute('href')).toBe('https://github.com/eco/air')
    expect(link.getAttribute('rel')!.split(' ').sort()).toEqual(['nofollow', 'noopener', 'noreferrer', 'ugc'])
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('says when a file cannot be read', async () => {
    getWorkFileUrl.mockResolvedValue({ ok: false, error: { key: 'errors.forbidden' } })
    show([sent])
    await press(within(all('organiser-download')[0]!).getAllByRole('button')[0]!)
    expect(saveFile).not.toHaveBeenCalled()
    expect(toasts()).toEqual([ru.errors.forbidden])
  })
})

describe('OrganiserActions', () => {
  type Props = ComponentProps<typeof OrganiserActions>
  const page = (change: Partial<Props>) => (
    <ToastProvider>
      <OrganiserActions
        hackathonId="h-1"
        next={null}
        opensAt={null}
        teams={2}
        small={[]}
        minTeamSize={2}
        editable
        {...change}
      />
      <Toaster />
    </ToastProvider>
  )
  const show = (change: Partial<Props>) => {
    const { rerender } = renderWithIntl(page(change))
    return (next: Partial<Props>) => rerender(inIntl(page(next)))
  }

  it('names the next step; after «Подвести итоги» there is none', () => {
    const rerender = show({ next: 'registration_open' })
    const step = () => (has('organiser-next-status') ? textOf(by('organiser-next-status')) : null)
    expect(step()).toBe(t.openRegistration)
    rerender({ next: 'in_progress' })
    expect(step()).toBe(t.start)
    rerender({ next: 'judging' })
    expect(step()).toBe(t.judge)
    rerender({ next: null })
    expect(step()).toBeNull()
    expect(by('organiser-edit').getAttribute('href')).toBe('/teacher/hackathons?edit=h-1')
  })

  it('leaves the form to the teachers: the admin has none', () => {
    const rerender = show({ next: 'judging', editable: false })
    expect(has('organiser-edit')).toBe(false)
    rerender({ next: null, editable: false })
    expect(has('organiser-actions')).toBe(false)
  })

  it('says when the registration begins instead of opening it too early', async () => {
    const rerender = show({ next: 'registration_open', opensAt: '18 дек., 10:00' })
    await press('organiser-next-status')
    expect(textOf(by('status-too-early'))).toContain('Регистрация с 18 дек., 10:00')
    expect(textOf(by('status-too-early'))).toContain(t.builder.openNowLater)
    expect(has('status-confirm')).toBe(false)
    await press(within(by('status-too-early')).getByRole('button', { name: ru.ui.close }))
    await waitFor(() => expect(has('status-too-early')).toBe(false))
    expect(setHackathonStatus).not.toHaveBeenCalled()

    rerender({ next: 'registration_open', opensAt: null })
    await press('organiser-next-status')
    expect(textOf(by('status-sheet'))).toContain(o.confirmOpen)
  })

  it('asks before it starts and lists the teams that are too small', async () => {
    setHackathonStatus.mockResolvedValue({ ok: true, data: { status: 'in_progress' } })
    show({ next: 'in_progress', small: [{ name: 'Один человек', size: 1 }] })
    await press('organiser-next-status')
    expect(textOf(by('status-sheet'))).toContain(o.confirmStart)
    expect(textOf(by('status-small-teams'))).toBe(`${o.belowMinList}Один человекМеньше минимума: 1 из 2`)
    expect(setHackathonStatus).not.toHaveBeenCalled()
    await press('status-confirm')
    expect(setHackathonStatus.mock.calls).toEqual([[{ hackathonId: 'h-1', status: 'in_progress' }]])
    await waitFor(() => expect(has('status-sheet')).toBe(false))
    expect(toasts()).toEqual([o.statusChanged])
  })

  it('says it when nobody has registered, and keeps small teams out of the other questions', async () => {
    const rerender = show({ next: 'in_progress', teams: 0 })
    await press('organiser-next-status')
    expect(textOf(by('status-sheet'))).toContain(o.noTeams)
    await press(screen.getByRole('button', { name: ru.ui.cancel }))
    await waitFor(() => expect(has('status-sheet')).toBe(false))
    rerender({ next: 'judging', small: [{ name: 'Один человек', size: 1 }] })
    await press('organiser-next-status')
    expect(textOf(by('status-sheet'))).toContain(o.confirmJudgingBody)
    expect(has('status-small-teams')).toBe(false)
  })

  it('stays open with the reason when somebody else was faster', async () => {
    setHackathonStatus.mockResolvedValue({ ok: false, error: { key: 'errors.invalid_transition' } })
    show({ next: 'registration_open' })
    await press('organiser-next-status')
    await press('status-confirm')
    expect(toasts()).toEqual([ru.errors.invalid_transition])
    expect(by<HTMLDialogElement>('status-sheet').open).toBe(true)
  })
})
