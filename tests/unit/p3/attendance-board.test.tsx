import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MarkAnswer, MarkRequest } from '@/features/attendance/components/mark-call'
import type { AttendanceBoardData, AttendanceRowData, MarkRow } from '@/features/attendance/types'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'

const callMark = vi.fn<(id: string, request: MarkRequest) => Promise<MarkAnswer>>()
const raiseCapacity = vi.fn()
const confirmAttendance = vi.fn()
const track = vi.fn(async () => {})
const refresh = vi.fn()
let signups: { id: string; status: string; confirmed_at: string | null }[] | null = null
/** What the database says about the places; null = no answer */
let places: { capacity: number | null; registered_count: number } | null = null

vi.mock('@/features/attendance/components/mark-call', () => ({ callMark }))
vi.mock('@/features/attendance/actions', () => ({
  raiseCapacity,
  confirmAttendance,
  setSignupHours: vi.fn(),
  adjustHours: vi.fn(),
}))
vi.mock('@/features/volunteer/actions', () => ({}))
vi.mock('@/features/analytics/actions', () => ({ trackClientEvent: track }))
// the scanner is fed through window.__qadamScan; its decoder has its own tests
vi.mock('barcode-detector/ponyfill', () => ({
  ZXING_WASM_VERSION: '0',
  prepareZXingModule: async () => {},
  BarcodeDetector: class {},
}))
vi.mock('@/lib/supabase/client', () => {
  const query: Record<string, unknown> = {}
  for (const step of ['select', 'eq', 'neq', 'order', 'abortSignal']) query[step] = () => query
  query.maybeSingle = async () => (places ? { data: places, error: null } : { data: null, error: { code: 'x' } })
  query.limit = async () => (signups ? { data: signups, error: null } : { data: null, error: { code: 'x' } })
  return { createClient: () => ({ from: () => query }) }
})
let pathname = '/teacher/initiatives/i-1'
const router = { refresh, push: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
const { AttendanceBoard } = await import('@/features/attendance/components/attendance-board')
const { AttendanceSkeleton } = await import('@/features/attendance/components/attendance-skeleton')
const { NotCurator } = await import('@/features/attendance/components/not-curator')
const { ToastProvider, Toaster } = await import('@/components/ui/toast')

const t = ru.attendance
const TOKEN = `qadam:p:${'a'.repeat(22)}`
const person = (n: number, over: Partial<AttendanceRowData> = {}): AttendanceRowData => ({
  signupId: `s-${n}`,
  userId: `u-${n}`,
  name: `Ученик ${n}`,
  gradeLabel: '9 класс',
  avatarPreset: null,
  status: 'registered',
  markedAtLabel: null,
  hours: 3,
  hoursChanged: false,
  confirmed: false,
  dispute: null,
  ...over,
})
const board = (over: Partial<AttendanceBoardData> = {}): AttendanceBoardData => ({
  initiativeId: 'i-1',
  title: 'Уборка двора',
  dateLabel: '25 декабря, 10:00–13:00',
  status: 'published',
  startsAt: new Date(Date.now() - 1_800_000).toISOString(),
  endsAt: new Date(Date.now() + 7_200_000).toISOString(),
  capacity: 10,
  registered: 3,
  hoursAwarded: 3,
  rows: [person(1), person(2), person(3)],
  queue: [],
  window: 'open',
  ended: false,
  signupClosed: true,
  signupClosesAt: new Date(Date.now() - 1_800_000).toISOString(),
  unconfirmed: 0,
  certificatesIssued: 0,
  mode: 'curator',
  canAdjust: false,
  ...over,
})
const answer = (n: number, over: Partial<MarkRow> = {}): MarkRow => ({
  result: 'marked',
  signup_id: `s-${n}`,
  user_id: `u-${n}`,
  display_name: `Ученик ${n}`,
  avatar_preset: null,
  grade: 9,
  status: 'attended',
  ...over,
})
const stranger = (over: Partial<MarkRow> = {}) =>
  answer(9, { result: 'not_registered', signup_id: null, status: null, ...over })

const screenOf = (data: AttendanceBoardData, props: Partial<ComponentProps<typeof AttendanceBoard>> = {}) => (
  <ToastProvider>
    <AttendanceBoard data={data} grants={[]} students={[]} {...props} />
    <Toaster placement="bottom" />
  </ToastProvider>
)
const show = (data = board(), seg = 'list') => {
  window.history.replaceState(null, '', `?seg=${seg}`)
  const view = renderWithIntl(screenOf(data))
  return { update: (next: AttendanceBoardData) => view.rerender(inIntl(screenOf(next))) }
}
const toggle = (n: number) =>
  within(document.querySelector<HTMLElement>(`[data-id="s-${n}"]`)!).getByTestId('attendance-toggle')
const counts = () => screen.getByTestId('attendance-counts').textContent
const scan = (text: string) => act(async () => window.__qadamScan!(text))
const results = () => within(screen.getByTestId('attendance-last-results')).getAllByRole('listitem')
const settle = () => act(async () => {})

beforeEach(() => {
  vi.clearAllMocks()
  callMark.mockReset()
  signups = null
  places = null
  vi.stubEnv('NEXT_PUBLIC_E2E', '1')
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  window.scrollTo = () => {}
})

describe('AttendanceBoard · the list (P3-S12)', () => {
  it('shows a tick at once, sends it once, and tells analytics nothing about who', async () => {
    let arrive: (answer: MarkAnswer) => void = () => {}
    callMark.mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    show()
    fireEvent.click(toggle(1))
    expect(counts()).toBe('Записались 3 · Отмечено 1')
    fireEvent.click(toggle(1))
    expect(callMark.mock.calls).toEqual([['i-1', { userId: 'u-1', present: true }]])
    await act(async () => arrive(answer(1)))
    expect(counts()).toBe('Записались 3 · Отмечено 1')
    expect(track.mock.calls).toEqual([['attendance_marked', { method: 'manual', actor: 'teacher' }, false]])
  })

  it('sends one call for two presses in the same moment', async () => {
    callMark.mockResolvedValue(answer(1))
    show()
    await act(async () => {
      toggle(1).click()
      toggle(1).click()
    })
    expect(callMark).toHaveBeenCalledTimes(1)
  })

  it('counts neither a repeated mark nor one taken away', async () => {
    callMark
      .mockResolvedValueOnce(answer(1, { status: 'no_show' }))
      .mockResolvedValueOnce(answer(2, { result: 'already_marked' }))
    show(board({ rows: [person(1, { status: 'attended' }), person(2)] }))
    fireEvent.click(toggle(1))
    await settle()
    expect(callMark).toHaveBeenLastCalledWith('i-1', { userId: 'u-1', present: false })
    fireEvent.click(toggle(2))
    await settle()
    expect(counts()).toBe('Записались 2 · Отмечено 1')
    expect(track).not.toHaveBeenCalled()
  })

  it('finds a name typed with «е» for «ё», and keeps «й» apart from «и»', () => {
    show(board({ rows: [person(1, { name: 'Алёна Королёва' }), person(2, { name: 'Айдос Ким' })] }))
    const found = (typed: string) => {
      fireEvent.change(
        screen.getByTestId('attendance-search').querySelector('input') ?? screen.getByRole('searchbox'),
        {
          target: { value: typed },
        },
      )
      return [...document.querySelectorAll('[data-testid="attendance-row"]')].map((row) => row.getAttribute('data-id'))
    }
    expect(found('королева')).toEqual(['s-1'])
    expect(found('АЛЁНА')).toEqual(['s-1'])
    expect(found('айдос')).toEqual(['s-2'])
    expect(found('аидос')).toEqual([])
  })

  it('takes a refused tick back and says why', async () => {
    callMark.mockResolvedValue({ error: 'errors.generic' })
    show()
    fireEvent.click(toggle(1))
    await settle()
    expect(counts()).toBe('Записались 3 · Отмечено 0')
    expect(screen.getByTestId('toast').textContent).toContain(ru.errors.generic)
    expect(track).not.toHaveBeenCalled()
  })

  it('offers a tick again after it was taken away; the confirmed list shows who did not come', () => {
    const rows = [person(1, { status: 'no_show' })]
    const { update } = show(board({ rows }))
    expect(toggle(1).textContent).toBe(t.board.mark)
    update(board({ rows, status: 'completed', ended: true }))
    expect(screen.queryByTestId('attendance-toggle')).toBeNull()
    expect(screen.getByText(ru.volunteer.status.no_show)).toBeTruthy()
  })

  it('marks everybody one after another and stops at the first real error', async () => {
    callMark
      .mockResolvedValueOnce(answer(1))
      .mockResolvedValueOnce(stranger({ user_id: 'u-2' })) // signed off a moment ago: not a reason to stop
      .mockResolvedValueOnce({ error: 'errors.rate_limited' })
    show(board({ rows: [person(1), person(2), person(3), person(4)] }))
    fireEvent.click(screen.getByTestId('attendance-mark-all'))
    await act(async () => fireEvent.click(screen.getByTestId('confirm-sheet-confirm')))
    await waitFor(() => expect(screen.getByText('Не получилось отметить: 3')).toBeTruthy())
    expect(callMark).toHaveBeenCalledTimes(3)
    expect(counts()).toBe('Записались 4 · Отмечено 1')
  })

  it.each([
    ['early', ru.errors.too_early],
    ['closed', ru.errors.attendance_window_closed],
  ] as const)('%s: reads the list, marks nobody', (window, reason) => {
    show(board({ window }))
    expect(screen.getByTestId('attendance-locked').textContent).toBe(reason)
    fireEvent.click(toggle(1))
    expect(callMark).not.toHaveBeenCalled()
    for (const id of ['attendance-mark', 'attendance-walkin', 'attendance-mark-all'])
      expect(screen.queryByTestId(id), id).toBeNull()
  })
})

describe('AttendanceBoard · the marks of others', () => {
  const same = [1, 2, 3].map((n) => ({ id: `s-${n}`, status: 'registered', confirmed_at: null }))

  it('asks for the list again only when a signup changed', async () => {
    signups = same
    show()
    await settle()
    expect(refresh).not.toHaveBeenCalled()
    signups = same.map((s, i) => (i === 0 ? { ...s, status: 'attended' } : s))
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('a failed look changes nothing', async () => {
    show()
    await settle()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('keeps its own mark when an older list arrives, and takes over a newer one', async () => {
    callMark.mockResolvedValue(answer(1))
    signups = same
    const { update } = show()
    await settle()
    fireEvent.click(toggle(1))
    await settle()
    update(board()) // asked for before the tick
    expect(counts()).toBe('Записались 3 · Отмечено 1')
    signups = same.map((s) => ({ ...s, status: 'attended' }))
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    update(board({ rows: [person(1, { status: 'no_show' }), person(2, { status: 'attended' }), person(3)] }))
    expect(counts()).toBe('Записались 3 · Отмечено 1')
    expect(toggle(1).textContent).toBe(t.board.mark)
  })
})

describe('AttendanceBoard · a mark that somebody else has changed since', () => {
  const taken = [person(1, { status: 'no_show' }), person(2), person(3)]
  const inDatabase = taken.map((row) => ({ id: row.signupId, status: row.status, confirmed_at: null }))
  const look = () => act(async () => document.dispatchEvent(new Event('visibilitychange')))

  it('goes when the list that shows the change came before anybody looked for changes', async () => {
    callMark.mockResolvedValue(answer(1))
    const { update } = show()
    fireEvent.click(toggle(1))
    await settle()
    // the hours of another row were saved: their answer brings the list, and it shows the mark taken back
    update(board({ rows: taken }))
    expect(counts()).toBe('Записались 3 · Отмечено 1')
    signups = inDatabase
    await look()
    expect(refresh).toHaveBeenCalledTimes(1)
    update(board({ rows: taken }))
    expect(counts()).toBe('Записались 3 · Отмечено 0')
    expect(toggle(1).textContent).toBe(t.board.mark)
    await look()
    expect(refresh).toHaveBeenCalledTimes(1) // a mark taken back is not a difference for ever
  })

  it('does not ask for the list because of a tick that is still on its way', async () => {
    callMark.mockReturnValue(new Promise(() => {}))
    signups = board().rows.map((row) => ({ id: row.signupId, status: row.status, confirmed_at: null }))
    show()
    await settle()
    fireEvent.click(toggle(1))
    await look()
    expect(refresh).not.toHaveBeenCalled()
  })
})

// On a slow line the list takes longer than the 10 s between two looks, and a newer question throws its answer away
describe('AttendanceBoard · a list that takes long to come', () => {
  const pass = async (ms: number) => {
    for (let i = 0; i < ms; i += 1000) await act(async () => vi.advanceTimersByTimeAsync(1000))
  }
  const listed = (attended: number) =>
    [1, 2, 3].map((n) => person(n, n <= attended ? { status: 'attended' } : { status: 'registered' }))
  const saved = (attended: number) =>
    listed(attended).map((row) => ({ id: row.signupId, status: row.status, confirmed_at: null }))
  const answers: (() => void)[] = []
  const arrive = () => act(async () => answers.splice(0).forEach((answer) => answer()))
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] })
    refresh.mockImplementation(() => new Promise<void>((resolve) => answers.push(resolve)))
  })
  afterEach(async () => {
    await arrive() // React ties every later transition to one that is still open
    refresh.mockReset()
    vi.useRealTimers()
  })

  it('is asked for once, until it is here', async () => {
    signups = saved(1)
    const { update } = show(board({ rows: listed(0) }))
    await pass(45_000)
    expect(refresh).toHaveBeenCalledTimes(1)
    await arrive()
    update(board({ rows: listed(1) }))
    expect(counts()).toBe('Записались 3 · Отмечено 1')
    signups = saved(2)
    await pass(11_000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('is asked for again when nothing has come for a minute', async () => {
    signups = saved(1)
    show(board({ rows: listed(0) }))
    await pass(58_000)
    expect(refresh).toHaveBeenCalledTimes(1)
    await pass(15_000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})

describe('AttendanceBoard · the next moment comes (P3-S12)', () => {
  const MINUTE = 60_000
  const HOUR = 60 * MINUTE
  const at = (ms: number) => new Date(Date.now() + ms).toISOString()
  /** Second by second: what a timer changes is on the page before the next one fires. */
  const pass = async (ms: number) => {
    for (let i = 0; i < ms; i += 1000) await act(async () => vi.advanceTimersByTimeAsync(1000))
  }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    signups = board().rows.map((row) => ({ id: row.signupId, status: row.status, confirmed_at: null }))
  })
  afterEach(() => {
    refresh.mockReset()
    vi.useRealTimers()
  })
  /** The page with this list, which every refresh brings again. */
  const server = (data: AttendanceBoardData) => {
    const { update } = show(data)
    refresh.mockImplementation(() => update({ ...data }))
  }

  // «ahead»: how much later it is by this device. The page came with what the server thinks.
  it.each([
    ['marking opens', { window: 'early', signupClosed: false }, HOUR, 3 * HOUR],
    ['the action begins and nobody signs up any more', { window: 'open', signupClosed: false }, 0, 3 * HOUR],
    ['the action ends', { window: 'open' }, -HOUR, 0],
    ['scanning closes', { window: 'open', ended: true }, -8 * HOUR, -6 * HOUR],
    ['marking closes', { window: 'manualOnly', ended: true }, -14 * 24 * HOUR - HOUR, -14 * 24 * HOUR],
  ] as const)('%s: the list is asked for, on a device ahead of time as well', async (_, state, start, end) => {
    const starts = at(start + MINUTE)
    const soon = board({ ...state, startsAt: starts, signupClosesAt: starts, endsAt: at(end + MINUTE) })
    server(soon)
    await pass(MINUTE - 1000)
    expect(refresh).not.toHaveBeenCalled()
    await pass(13_000) // and up to 10 s until the next look at the signups
    expect(refresh).toHaveBeenCalled()
    cleanup()
    refresh.mockReset()

    const began = at(start - 20_000)
    const ahead = board({ ...state, startsAt: began, signupClosesAt: began, endsAt: at(end - 20_000) })
    server(ahead) // does not think so yet
    await pass(21_000)
    const asked = refresh.mock.calls.length
    expect(asked).toBeGreaterThan(0)
    await pass(20_000)
    expect(refresh.mock.calls.length).toBeGreaterThan(asked)
    expect(refresh.mock.calls.length).toBeLessThanOrEqual(4) // never more than every 10 s
  })

  it('a deadline before marking opens counts as well', async () => {
    const early = { window: 'early', signupClosed: false, startsAt: at(5 * HOUR), endsAt: at(6 * HOUR) } as const
    server(board({ ...early, signupClosesAt: at(MINUTE) }))
    await pass(MINUTE - 1000)
    expect(refresh).not.toHaveBeenCalled()
    await pass(13_000)
    expect(refresh).toHaveBeenCalled()
  })

  it('asks less and less often when the clock of the device is hours ahead', async () => {
    server(board({ window: 'early', startsAt: at(-2 * HOUR), endsAt: at(0) }))
    await pass(HOUR)
    expect(refresh.mock.calls.length).toBeGreaterThan(2)
    expect(refresh.mock.calls.length).toBeLessThan(8)
  })

  it('nothing comes after marking has closed', async () => {
    show(board({ window: 'closed', ended: true, startsAt: at(-400 * HOUR), endsAt: at(-399 * HOUR) }))
    await pass(HOUR)
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('AttendanceBoard · the scanner (P3-S13, P3-S14)', () => {
  it('marks a participant and remembers the answer', async () => {
    callMark.mockResolvedValue(answer(2))
    show(board(), 'scan')
    await scan(TOKEN)
    expect(callMark).toHaveBeenCalledWith('i-1', { token: TOKEN })
    expect(screen.getByTestId('attendance-counter').textContent).toBe('Отмечено 1 из 3')
    expect(results()[0]!.textContent).toMatch(/Ученик 2 — на месте.*9 класс.*\d\d:\d\d/)
    expect(track.mock.calls).toEqual([['attendance_marked', { method: 'qr', actor: 'teacher' }, false]])
  })

  it.each([`${window.location.origin}/coupon/AbCdEfGhIjKlMnOpQrSt_-`, 'https://example.com', 'text'])(
    'refuses %s without a call',
    async (code) => {
      show(board(), 'scan')
      await scan(code)
      expect(callMark).not.toHaveBeenCalled()
      expect(results()[0]!.textContent).toContain(t.codeWrong)
    },
  )

  it('keeps the last five answers, and one row for a code that stays in view', async () => {
    show(board(), 'scan')
    for (let n = 1; n <= 7; n++) {
      callMark.mockResolvedValueOnce(answer(n))
      await scan(`${TOKEN.slice(0, -1)}${n}`)
    }
    expect(results().map((row) => row.textContent!.match(/Ученик \d/)![0])).toEqual(
      [7, 6, 5, 4, 3].map((n) => `Ученик ${n}`),
    )
    for (let i = 0; i < 3; i++) await scan(`text ${i}`)
    expect(results().filter((row) => row.textContent!.includes(t.codeWrong))).toHaveLength(1)
  })

  it('asks before it adds somebody who did not sign up', async () => {
    callMark.mockResolvedValueOnce(stranger()).mockResolvedValueOnce(answer(9))
    show(board(), 'scan')
    await scan(TOKEN)
    expect(screen.getByTestId('attendance-counter').textContent).toBe('Отмечено 0 из 3')
    await act(async () => fireEvent.click(screen.getByTestId('attendance-scan-add')))
    expect(callMark).toHaveBeenLastCalledWith('i-1', { userId: 'u-9', walkIn: true })
    expect(screen.getByTestId('attendance-counter').textContent).toBe('Отмечено 1 из 4')
    expect(screen.queryByTestId('attendance-scan-add')).toBeNull()
    expect(track.mock.calls).toEqual([['attendance_marked', { method: 'walk_in', actor: 'teacher' }, false]])
  })

  it('no place left: the curator adds one and the student in one step', async () => {
    callMark.mockResolvedValue(stranger())
    raiseCapacity.mockImplementation(async () => {
      callMark.mockResolvedValue(answer(9))
      return { ok: true, data: { capacity: 4 } }
    })
    show(board({ capacity: 3 }), 'scan')
    await scan(TOKEN)
    await act(async () => fireEvent.click(screen.getByTestId('attendance-scan-add')))
    expect(raiseCapacity).not.toHaveBeenCalled()
    const sheet = screen.getByTestId('attendance-add-capacity')
    expect(sheet.textContent).toContain(t.addCapacityBody)
    await act(async () => fireEvent.click(within(sheet).getByTestId('confirm-sheet-confirm')))
    expect(raiseCapacity.mock.calls).toEqual([[{ initiativeId: 'i-1' }]])
    expect(screen.getByTestId('attendance-counter').textContent).toBe('Отмечено 1 из 4')
  })

  it('does not add a second place when only the mark was lost', async () => {
    callMark.mockResolvedValue(stranger())
    raiseCapacity.mockImplementation(async () => {
      callMark.mockResolvedValueOnce({ error: 'errors.generic' }).mockResolvedValue(answer(9))
      return { ok: true, data: { capacity: 4 } }
    })
    show(board({ capacity: 3 }), 'scan')
    await scan(TOKEN)
    await act(async () => fireEvent.click(screen.getByTestId('attendance-scan-add')))
    for (let i = 0; i < 2; i++) await act(async () => fireEvent.click(screen.getByTestId('confirm-sheet-confirm')))
    expect(raiseCapacity).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('attendance-counter').textContent).toBe('Отмечено 1 из 4')
  })

  it('starts no camera when marking by QR is over', () => {
    show(board({ window: 'manualOnly', ended: true }), 'scan')
    expect(screen.getByTestId('attendance-locked').textContent).toBe(ru.errors.qr_window_closed)
    expect(screen.queryByTestId('attendance-scanner')).toBeNull()
  })
})

describe('AttendanceBoard · a coordinator (P3-S15)', () => {
  const mine = (over: Partial<AttendanceBoardData> = {}) => board({ mode: 'coordinator', ...over })

  it('begins with the scanner and has no say in hours, the list or the action', () => {
    window.history.replaceState(null, '', '/scan?initiative=i-1')
    const ended = mine({ ended: true, rows: [person(1, { status: 'attended' }), person(2)] })
    const { rerender } = renderWithIntl(screenOf(ended))
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Сканер', 'Список', 'Очередь'])
    expect(screen.getByTestId('attendance-scanner')).toBeTruthy()
    window.history.replaceState(null, '', '/scan?initiative=i-1&seg=list')
    rerender(inIntl(screenOf(ended)))
    expect(screen.getAllByTestId('attendance-toggle')).toHaveLength(2)
    for (const id of ['attendance-confirm', 'attendance-row-menu', 'attendance-mark-all', 'initiative-menu'])
      expect(screen.queryByTestId(id), id).toBeNull()
  })

  it('no place left: says whom to ask and offers nothing', async () => {
    callMark.mockResolvedValue(stranger())
    show(mine({ capacity: 3 }), 'scan')
    await scan(TOKEN)
    expect(results()[0]!.textContent).toContain(t.full)
    expect(screen.queryByTestId('attendance-scan-add')).toBeNull()
  })

  it('a place added since the page was opened is offered at once', async () => {
    callMark.mockResolvedValue(stranger())
    places = { capacity: 4, registered_count: 3 }
    show(mine({ capacity: 3 }), 'scan')
    await scan(TOKEN)
    expect(results()[0]!.textContent).toContain(t.notOnList)
    callMark.mockResolvedValue(answer(9))
    await act(async () => fireEvent.click(screen.getByTestId('attendance-scan-add')))
    expect(callMark).toHaveBeenLastCalledWith('i-1', { userId: 'u-9', walkIn: true })
    expect(screen.getByTestId('attendance-counter').textContent).toBe('Отмечено 1 из 4')
  })

  it.each([
    ['the limit is gone', { capacity: null, registered_count: 3 }, true],
    ['somebody took the new place', { capacity: 4, registered_count: 4 }, false],
  ])('%s', async (_, now, offered) => {
    callMark.mockResolvedValue(stranger())
    places = now
    show(mine({ capacity: 3 }), 'scan')
    await scan(TOKEN)
    expect(screen.queryAllByTestId('attendance-scan-add')).toHaveLength(offered ? 1 : 0)
    expect(results()[0]!.textContent).toContain(offered ? t.notOnList : t.full)
  })

  it('cannot mark themselves', async () => {
    callMark.mockResolvedValue({ error: 'errors.cannot_mark_self' })
    show(mine(), 'scan')
    await scan(TOKEN)
    expect(results()[0]!.textContent).toContain(ru.errors.cannot_mark_self)
    expect(track).not.toHaveBeenCalled()
  })
})

describe('AttendanceSkeleton', () => {
  afterEach(() => {
    pathname = '/teacher/initiatives/i-1'
  })
  /** The heights of its blocks */
  const blocks = () => {
    const { container } = renderWithIntl(<AttendanceSkeleton />)
    return [...container.querySelectorAll<HTMLElement>('[data-variant="card"] > [style]')].map((el) => el.style.height)
  }
  it('keeps the place of the title and of the counts', () => {
    expect(blocks()).toEqual(['36px', '52px', '84px', '44px', '48px'])
  })
  it('at the door there are no counts, and on a computer no title above the list', () => {
    pathname = '/scan'
    expect(blocks()).toEqual(['36px', '52px', '44px', '48px'])
    expect(document.querySelector('[data-testid="skeleton"]')!.parentElement!.className).toContain('lg:hidden')
  })
})

describe('the status in words', () => {
  const pill = () => screen.getByTestId('attendance-board').querySelector('[data-tone]')?.textContent
  it('nobody signs up for an action that is over, confirmed or not', () => {
    const { update } = show(board({ signupClosed: false }))
    expect(screen.getByText(ru.volunteer.initiativeStatus.published)).toBeTruthy()
    update(board({ signupClosed: true })) // it has begun, or its deadline has passed
    expect(pill()).toBe(ru.volunteer.closed)
    update(board({ ended: true, signupClosed: true }))
    expect(pill()).toBe(ru.volunteer.initiativeStatus.completed)
    expect(screen.getByTestId('attendance-confirm')).toBeTruthy() // the action itself still waits for its curator
    update(board({ ended: true, signupClosed: true, status: 'cancelled' }))
    expect(pill()).toBe(ru.volunteer.initiativeStatus.cancelled)
  })

  it('says the same to another teacher', () => {
    const { initiativeId, title, dateLabel, capacity, registered } = board()
    const action = { initiativeId, title, dateLabel, capacity, registered, status: 'published' } as const
    renderWithIntl(<NotCurator action={{ ...action, ended: true, signupClosed: true }} />)
    expect(pill()).toBe(ru.volunteer.initiativeStatus.completed)
  })
})

describe('AttendanceBoard · the confirmation (P3-S17)', () => {
  const over = (more: Partial<AttendanceBoardData> = {}) =>
    board({
      ended: true,
      rows: [person(1, { status: 'attended' }), person(2, { status: 'attended', hoursChanged: true }), person(3)],
      ...more,
    })

  it('says who gets what, confirms, then only reads', async () => {
    confirmAttendance.mockResolvedValue({ ok: true, data: { issued: 2, capped: 1 } })
    const { update } = show(over())
    expect(screen.queryByTestId('attendance-mark')).toBeNull()
    fireEvent.click(screen.getByTestId('attendance-confirm'))
    const sheet = screen.getByTestId('attendance-confirm-sheet')
    expect(sheet.textContent).toContain('2 участника получат по 3 ч и грамоту. 1 не отмечен')
    expect(sheet.textContent).toContain('Часы изменены: 1')
    await act(async () => fireEvent.click(screen.getByTestId('attendance-confirm-submit')))
    update(
      over({ status: 'completed', certificatesIssued: 2, rows: [person(1, { status: 'attended', confirmed: true })] }),
    )
    const notice = screen.getByTestId('attendance-confirmed-notice').textContent
    expect(notice).toContain('Список подтверждён · выдано грамот: 2')
    expect(notice).toContain('У 1 участника часы ограничены')
    expect(screen.queryByTestId('attendance-confirm')).toBeNull()
    expect(screen.queryByTestId('attendance-toggle')).toBeNull()
  })

  it('without hours the sheet speaks of the certificate alone', () => {
    show(over({ hoursAwarded: 0 }))
    fireEvent.click(screen.getByTestId('attendance-confirm'))
    expect(screen.getByTestId('attendance-confirm-sheet').textContent).toContain('2 участника получат грамоту.')
  })

  it('is not offered before the end, nor for an empty list', () => {
    const { update } = show(over({ ended: false }))
    expect(screen.queryByTestId('attendance-confirm')).toBeNull()
    update(over({ rows: [] }))
    expect(screen.queryByTestId('attendance-confirm')).toBeNull()
  })

  it('leaves the school a week for corrections', () => {
    const rows = [person(1, { status: 'attended', confirmed: true })]
    const { update } = show(over({ status: 'completed', rows, canAdjust: true }))
    expect(screen.getByTestId('attendance-row-menu')).toBeTruthy()
    update(over({ status: 'completed', rows, canAdjust: false }))
    expect(screen.queryByTestId('attendance-row-menu')).toBeNull()
  })
})
