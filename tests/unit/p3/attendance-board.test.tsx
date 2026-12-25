import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
  for (const step of ['select', 'eq', 'neq', 'order']) query[step] = () => query
  query.limit = async () => (signups ? { data: signups, error: null } : { data: null, error: { code: 'x' } })
  return { createClient: () => ({ from: () => query }) }
})
const router = { refresh, push: vi.fn(), back: vi.fn() }
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => router,
  usePathname: () => '/teacher/initiatives/i-1',
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
const { AttendanceBoard } = await import('@/features/attendance/components/attendance-board')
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

  it('cannot mark themselves', async () => {
    callMark.mockResolvedValue({ error: 'errors.cannot_mark_self' })
    show(mine(), 'scan')
    await scan(TOKEN)
    expect(results()[0]!.textContent).toContain(ru.errors.cannot_mark_self)
    expect(track).not.toHaveBeenCalled()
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
