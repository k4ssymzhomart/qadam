import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, Toaster } from '@/components/ui/toast'
import type * as Actions from '@/features/hackathons/actions'
import type { HackathonViewState, LedTeam } from '@/features/hackathons/types'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { inIntl, renderWithIntl } from '../render'

// What a student can do on /hackathons/[id] in every state (P4-S14, S15), and what becomes of an answer.
const actions = {
  registerTeam: vi.fn<typeof Actions.registerTeam>(),
  unregisterTeam: vi.fn<typeof Actions.unregisterTeam>(),
  ensureMaterialsWork: vi.fn<typeof Actions.ensureMaterialsWork>(),
}
vi.mock('@/features/hackathons/actions', () => actions)
vi.mock('@/features/hackathons/components/materials-sheet', () => ({
  MaterialsSheet: ({ taken }: { taken: boolean }) => <p data-testid="materials-sheet" data-taken={taken} />,
}))
vi.mock('@/features/teams/components/team-call-sheet', () => ({
  TeamCallSheet: ({ context, name, about }: Record<string, string>) => (
    <p data-testid="teamcall-sheet">{[context, name, about].join(' | ')}</p>
  ),
}))
const router = { replace: vi.fn(), push: vi.fn(), back: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => router,
}))
const { HackathonActions } = await import('@/features/hackathons/components/hackathon-actions')
type Props = ComponentProps<typeof HackathonActions>

const t = ru.hackathons
const team = (id: string, size: number, fits = true): LedTeam => ({
  id,
  name: `Команда ${id}`,
  members: Array.from({ length: size }, (_, i) => ({ name: `${id}-${i + 1}`, avatar: null })),
  size,
  fits,
})
const mine = { id: 'eco', name: 'Команда eco', isLead: true, submittedAt: null }
type Change = Partial<Props['hackathon']> & Pick<Partial<Props>, 'team' | 'full'>
const page = (state: HackathonViewState, { team = null, full = false, ...change }: Change = {}) => (
  <ToastProvider>
    <HackathonActions
      hackathon={{
        id: 'h-1',
        title: 'Smart City Hack',
        state,
        teamSize: { min: 2, max: 4 },
        ledTeams: [],
        registrationFrom: null,
        registrationUntil: null,
        submitUntil: null,
        timeLeft: null,
        results: [],
        ...change,
      }}
      team={team}
      full={full}
    />
    <Toaster />
  </ToastProvider>
)
const show = (state: HackathonViewState, change?: Change) => {
  const { rerender } = renderWithIntl(page(state, change))
  /** As after `refresh()` */
  return (next: HackathonViewState, changed?: Change) => rerender(inIntl(page(next, changed)))
}
const by = (id: string) => screen.getByTestId(id)
const all = (id: string) => screen.queryAllByTestId(id)
const has = (id: string) => all(id).length > 0
const press = async (target: string | HTMLElement) => {
  fireEvent.click(typeof target === 'string' ? by(target) : target)
  await act(async () => {})
}
/** The words, and the ink buttons: there is never more than one */
const seen = () => textOf(by('hackathon-actions'))
const ink = () =>
  [...by('hackathon-actions').querySelectorAll<HTMLElement>('[data-variant="ink"]')].map((b) => b.dataset.testid)
const said = () => all('sheet-message').concat(all('toast')).map(textOf)
const no = (key: string) => ({ ok: false as const, error: { key } })
const yes = { ok: true as const, data: undefined }

beforeEach(() => {
  vi.resetAllMocks()
  for (const action of Object.values(actions)) action.mockResolvedValue(yes as never)
})
afterEach(() => vi.useRealTimers())

describe('one thing to do in every state', () => {
  const results = [{ rank: 1, team: 'Первые' }]
  const near = [team('eco', 1, false)]
  const states: [HackathonViewState, Change, string | null, string][] = [
    ['readOnly', {}, null, ''],
    ['soon', { registrationFrom: '16 дек., 10:00' }, null, `${t.soon}Регистрация с 16 дек., 10:00`],
    ['soon', {}, null, t.soon],
    ['buildTeam', { registrationUntil: '18 дек., 18:00' }, 'hackathon-build-team', 'Регистрация до 18 дек., 18:00'],
    ['register', { ledTeams: [team('eco', 2)] }, 'hackathon-register', t.register],
    ['sizeHint', { ledTeams: near }, 'hackathon-size-hint', 'В команде 1, нужно 2–4. Позови ещё участников.'],
    ['registrationClosed', {}, null, t.registrationClosed],
    ['registrationClosed', { full: true }, null, ru.errors.hackathon_full],
    ['registered', { team: mine }, null, t.registered],
    ['running', {}, null, t.registrationClosed],
    ['upload', { team: mine, timeLeft: { days: 1, hours: 3, minutes: 5 } }, 'hackathon-upload', t.upload],
    ['submitted', { team: { ...mine, submittedAt: '20 дек., 17:42' } }, null, 'Материалы отправлены · 20 дек., 17:42'],
    ['submissionClosed', { team: mine }, null, t.closed],
    ['judging', {}, null, ''],
    ['judging', { team: { ...mine, submittedAt: '20 дек., 17:42' } }, null, 'Материалы отправлены · 20 дек., 17:42'],
    ['certificate', {}, 'hackathon-certificate', ru.volunteer.detail.openCertificate],
    ['certificate', { results }, 'hackathon-certificate', t.seeResults],
    ['results', { results }, 'hackathon-results', t.seeResults],
    ['results', {}, null, t.results.noPlaces],
  ]
  it.each(states)('%s %j', (state, change, action, words) => {
    show(state, change)
    expect(ink()).toEqual(action ? [action] : [])
    if (words === '') expect(seen()).toBe('')
    else expect(seen()).toContain(words)
  })

  it('leads to the team that has the wrong size, and to my certificates', () => {
    const show2 = show('sizeHint', { ledTeams: [team('one', 1, false), team('five', 5, false)] })
    const link = () => by('hackathon-size-hint').getAttribute('href')
    expect(link()).toBe('/teams/one')
    show2('sizeHint', { ledTeams: [team('five', 5, false)] })
    expect(link()).toBe('/teams/five')
    expect(seen()).toContain('В команде 5, нужно 2–4. Измени состав команды.')
    show2('certificate')
    expect(by('hackathon-certificate').getAttribute('href')).toBe('/me/certificates')
  })

  it('lets only the lead take the registration back', () => {
    const rerender = show('registered', { team: mine })
    expect(has('hackathon-unregister')).toBe(true)
    rerender('registered', { team: { ...mine, isLead: false } })
    expect(has('hackathon-unregister')).toBe(false)
  })
})

describe('«Собрать команду» (P4-S14)', () => {
  it('opens the call of a team with the name of the hackathon', async () => {
    show('buildTeam')
    await press('hackathon-build-team')
    expect(textOf(by('teamcall-sheet'))).toContain('hackathon | Команда · Smart City Hack')
  })
})

describe('«Зарегистрировать команду» (P4-S14)', () => {
  const open = async (ledTeams: LedTeam[]) => {
    const rerender = show('register', { ledTeams })
    await press('hackathon-register')
    return rerender
  }
  const sheet = () => textOf(by('register-sheet'))

  it('shows who is in the only team that fits, and registers it', async () => {
    await open([team('eco', 2)])
    expect(sheet()).toContain('Зарегистрировать «Команда eco»?')
    expect(within(by('team-people')).getAllByRole('listitem').map(textOf)).toEqual([
      expect.stringContaining('eco-1'),
      expect.stringContaining('eco-2'),
    ])
    expect(has('register-team')).toBe(false)
    await press('register-confirm')
    expect(actions.registerTeam.mock.calls).toEqual([[{ hackathonId: 'h-1', teamId: 'eco' }]])
    await waitFor(() => expect(has('register-sheet')).toBe(false))
  })

  it('lets me choose among those that fit and says why the others do not', async () => {
    await open([team('solo', 1, false), team('eco', 2), team('big', 4)])
    expect(sheet()).toContain(t.pickTeam)
    expect(all('register-team').map((row) => row.dataset.id)).toEqual(['eco', 'big'])
    expect(textOf(by('register-unfit'))).toBe('Команда solo · Сейчас 1, нужно 2–4')
    await press(screen.getByRole('radio', { name: 'Команда big' }))
    expect(within(by('team-people')).getAllByRole('listitem')).toHaveLength(4)
    await press('register-confirm')
    expect(actions.registerTeam).toHaveBeenCalledWith({ hackathonId: 'h-1', teamId: 'big' })
  })

  it('stays open after a refusal and shows the team as it is now', async () => {
    actions.registerTeam.mockResolvedValue(no('errors.team_size_out_of_range'))
    const rerender = await open([team('eco', 2)])
    await press('register-confirm')
    // Somebody has left the team meanwhile; the action has read the page again
    rerender('sizeHint', { ledTeams: [team('eco', 1, false)] })
    expect(said()).toEqual([ru.errors.team_size_out_of_range])
    expect(textOf(by('register-unfit'))).toBe('Команда eco · Сейчас 1, нужно 2–4')
    expect(has('register-confirm')).toBe(false)
    expect(sheet()).not.toContain(t.registerSheetBody)
    // The pressed button is gone: the keyboard goes on from «Закрыть»
    expect(textOf(document.activeElement as HTMLElement)).toBe(ru.ui.close)
  })

  it('offers nothing any more when the last place has gone', async () => {
    actions.registerTeam.mockResolvedValue(no('errors.hackathon_full'))
    const rerender = await open([team('eco', 2)])
    await press('register-confirm')
    rerender('registrationClosed', { ledTeams: [team('eco', 2)], full: true })
    expect(said()).toEqual([ru.errors.hackathon_full])
    expect(has('register-confirm')).toBe(false)
  })

  it('can be tried again after a lost answer', async () => {
    actions.registerTeam.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await open([team('eco', 2)])
    await press('register-confirm')
    expect(said()).toEqual([ru.errors.generic])
    await press('register-confirm')
    expect(actions.registerTeam).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(has('register-sheet')).toBe(false))
  })
})

describe('«Отменить регистрацию»', () => {
  it('asks first', async () => {
    show('registered', { team: mine })
    await press('hackathon-unregister')
    expect(textOf(by('unregister-sheet'))).toContain(t.unregisterConfirm)
    expect(actions.unregisterTeam).not.toHaveBeenCalled()
    await press('confirm-sheet-confirm')
    expect(actions.unregisterTeam.mock.calls).toEqual([[{ hackathonId: 'h-1', teamId: 'eco' }]])
    await waitFor(() => expect(said()).toEqual([t.unregistered]))
  })
})

describe('«Загрузить материалы» (P4-S15)', () => {
  const upload = { team: mine, timeLeft: { days: 0, hours: 0, minutes: 2 }, submitUntil: '21 дек., 16:00' }

  it('opens the work of the team, and keeps it open when the time is over', async () => {
    actions.ensureMaterialsWork.mockResolvedValue({ ok: true, data: { workId: 'w', form: {} } } as never)
    const rerender = show('upload', upload)
    await press('hackathon-upload')
    expect(actions.ensureMaterialsWork).toHaveBeenCalledWith({ hackathonId: 'h-1', teamId: 'eco' })
    expect(by('materials-sheet').dataset.taken).toBe('true')
    rerender('submissionClosed', { team: mine })
    expect(by('materials-sheet').dataset.taken).toBe('false')
  })

  it('says why it cannot be opened', async () => {
    actions.ensureMaterialsWork.mockResolvedValue(no('errors.submission_closed'))
    show('upload', upload)
    await press('hackathon-upload')
    expect(said()).toEqual([t.closed])
    expect(has('materials-sheet')).toBe(false)
  })
})

describe('the time that is left', () => {
  const left = () => textOf(by('hackathon-deadline'))
  const at = (days: number, hours: number, minutes: number, submitUntil: string | null = null): Change => ({
    team: mine,
    timeLeft: { days, hours, minutes },
    submitUntil,
  })

  it('has two units at most', () => {
    const rerender = show('upload', at(1, 3, 5, '21 дек., 16:00'))
    expect(left()).toBe('До дедлайна 1 дн. 3 чСдать до 21 дек., 16:00')
    rerender('upload', at(0, 3, 5))
    expect(left()).toBe('До дедлайна 3 ч 5 мин')
    rerender('upload', at(0, 0, 5))
    expect(left()).toBe('До дедлайна 5 мин')
  })

  it('goes on by itself without being read aloud, and reads the page again when it is over', () => {
    vi.useFakeTimers({ now: new Date('2026-12-21T10:58:00Z') })
    show('upload', at(0, 0, 2))
    expect(by('hackathon-deadline').closest('[aria-live], [role="status"], [role="timer"]')).toBeNull()
    act(() => vi.advanceTimersByTime(50_000))
    expect(left()).toBe('До дедлайна 2 мин')
    act(() => vi.advanceTimersByTime(10_000))
    expect(left()).toBe('До дедлайна 1 мин')
    expect(router.refresh).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(60_000))
    expect(router.refresh).toHaveBeenCalledOnce()
    act(() => vi.advanceTimersByTime(60_000))
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('catches up at once when a sleeping phone comes back', () => {
    vi.useFakeTimers({ now: new Date('2026-12-21T09:00:00Z') })
    show('upload', at(0, 2, 0))
    vi.setSystemTime(new Date('2026-12-21T10:45:00Z')) // no timer has run meanwhile
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(left()).toBe('До дедлайна 15 мин')
  })
})

describe('«Смотреть итоги»', () => {
  it('names the places', async () => {
    show('results', {
      results: [
        { rank: 1, team: 'Первые' },
        { rank: 2, team: 'Вторые' },
      ],
    })
    await press('hackathon-results')
    expect(within(by('results-sheet')).getAllByRole('listitem').map(textOf)).toEqual(['1 местоПервые', '2 местоВторые'])
  })
})
