import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { AttendanceBoardData, AttendanceRowData } from '@/features/attendance/types'
import type { ActionResult } from '@/lib/errors'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

// P5 on the page of an action (§6.2.4): the list in columns from 1200 px, and «Скачать список (XLSX)».
const downloadExport = vi.fn<(url: string, signal: AbortSignal) => Promise<ActionResult>>()
vi.mock('@/features/export/download', () => ({ downloadExport }))
vi.mock('@/features/volunteer/actions', () => ({}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => '/teacher/initiatives/i-1',
}))
const { InitiativeMenu } = await import('@/features/attendance/components/initiative-menu')
const { ListPanel } = await import('@/features/attendance/components/list-panel')

const t = ru.attendance
let width = 1200
beforeEach(() => {
  vi.clearAllMocks()
  downloadExport.mockResolvedValue({ ok: true, data: undefined })
  width = 1200
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: width >= Number(/min-width: ([\d.]+)rem/.exec(query)?.[1] ?? Infinity) * 16,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
})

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
const marked = { status: 'attended', markedAtLabel: '10:02' } as const
const rows = [
  person(1, marked),
  person(2, { ...marked, hours: 2.5, hoursChanged: true, dispute: 'Часы не те' }),
  person(3),
]

type PanelProps = Partial<Parameters<typeof ListPanel>[0]>
const panel = (props: PanelProps) => (
  <ListPanel rows={rows} isPending={() => false} onChangeHours={vi.fn()} search={null} {...props} />
)
const curator = () => ({ onToggle: vi.fn(), canChangeHours: () => true, onChangeHours: vi.fn(), onUnmark: vi.fn() })
const cells = (n: number) =>
  [...document.querySelectorAll(`[data-id="s-${n}"] > *`)].map((cell) => textOf(cell).replace('УН', ''))

describe('the list of an action from 1200 px', () => {
  it('is a table with the hours of everybody who is marked, and exists once', () => {
    renderWithIntl(panel(curator()))
    const table = screen.getByRole('table', { name: t.table.caption })
    expect(within(table).getAllByRole('columnheader').map(textOf)).toEqual([
      'Ученик',
      'Класс',
      'Отметка',
      'Часы',
      'Время',
      'Действия',
    ])
    expect(screen.queryByRole('list', { name: t.board.list })).toBeNull()
    expect(screen.getAllByTestId('attendance-row')).toHaveLength(3)
    expect(screen.getAllByTestId('attendance-toggle')).toHaveLength(3)
    expect(cells(1).slice(1, 5)).toEqual(['9 класс', t.board.marked, '+3 ч', '10:02'])
    expect(cells(2).slice(1, 5)).toEqual(['9 класс', t.board.marked, '+2,5 ч', '10:02'])
    expect(cells(3).slice(1)).toEqual(['9 класс', t.board.mark, '', '', ''])
    expect(textOf(document.querySelector('[data-id="s-2"]'))).toContain('Сообщение об ошибке: Часы не те')
  })

  it('marks, changes the hours and takes the mark back like the rows of the phone', async () => {
    const calls = curator()
    renderWithIntl(panel(calls))
    fireEvent.click(screen.getByRole('button', { name: 'Отметить: Ученик 3' }))
    expect(calls.onToggle).toHaveBeenCalledExactlyOnceWith(rows[2], true)
    const choose = async (name: string) => {
      fireEvent.click(
        within(document.querySelector<HTMLElement>('[data-id="s-1"]')!).getByTestId('attendance-row-menu'),
      )
      await act(async () => void fireEvent.click(screen.getByRole('menuitem', { name })))
    }
    await choose(t.board.changeHours)
    expect(calls.onChangeHours).toHaveBeenCalledExactlyOnceWith(rows[0])
    await choose(t.board.unmark)
    expect(calls.onUnmark).toHaveBeenCalledExactlyOnceWith(rows[0])
  })

  it('waits visibly for an answer, and says why nobody can be marked', () => {
    const { rerender } = renderWithIntl(panel({ ...curator(), isPending: (id) => id === 's-1' }))
    const chip = () => screen.getAllByTestId('attendance-toggle')[0]!
    expect(chip().getAttribute('aria-busy')).toBe('true')
    expect(cells(1)[4]).toBe('') // the time comes with the answer
    rerender(inIntl(panel({ locked: 'Рано отмечать' })))
    expect(chip().getAttribute('aria-disabled')).toBe('true')
    expect(textOf(document.getElementById(chip().getAttribute('aria-describedby')!))).toBe('Рано отмечать')
  })

  it('has no column of buttons for a coordinator', () => {
    renderWithIntl(panel({ onToggle: vi.fn() }))
    expect(screen.getAllByRole('columnheader')).toHaveLength(5)
    expect(screen.queryByTestId('attendance-row-menu')).toBeNull()
  })

  it('finds people in it; nobody found is no empty table', () => {
    renderWithIntl(panel(curator()))
    const search = (value: string) => fireEvent.change(screen.getByTestId('attendance-search'), { target: { value } })
    search('ученик 2')
    expect(screen.getAllByTestId('attendance-row')).toHaveLength(1)
    search('Иванов')
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText(ru.ui.nothingFound)).not.toBeNull()
  })

  it('stays a list below', () => {
    width = 1199
    renderWithIntl(panel(curator()))
    expect(screen.queryByRole('table')).toBeNull()
    expect(within(screen.getByRole('list', { name: t.board.list })).getAllByTestId('attendance-row')).toHaveLength(3)
  })
})

describe('«Скачать список (XLSX)» in the menu of an action (P5-S16)', () => {
  const show = (status: AttendanceBoardData['status']) =>
    renderWithIntl(
      <ToastProvider>
        <InitiativeMenu
          data={
            {
              initiativeId: 'i-1',
              title: 'Уборка двора',
              status,
              window: 'closed',
              ended: true,
              endsAt: '2026-12-25T10:00:00Z',
            } as AttendanceBoardData
          }
          grants={[]}
          students={[]}
          untilLabel={null}
        />
      </ToastProvider>,
    )
  const openMenu = () => fireEvent.click(screen.getByTestId('initiative-menu'))

  it.each([
    ['xlsx', '/api/export/initiatives/i-1/participants?format=xlsx'],
    ['csv', '/api/export/initiatives/i-1/participants?format=csv'],
  ] as const)('opens the export sheet for the participants (%s)', async (format, url) => {
    show('completed')
    openMenu()
    const item = screen.getByTestId('initiative-export-participants')
    expect(textOf(item)).toBe(ru.export.downloadList)
    await act(async () => void fireEvent.click(item))
    const sheet = screen.getByTestId('export-sheet')
    expect(textOf(sheet)).toContain('Участники: Уборка двора')
    expect(screen.queryByTestId('export-format-pdf')).toBeNull()
    if (format === 'csv') fireEvent.click(screen.getByTestId('export-format-csv'))
    await act(async () => void fireEvent.click(screen.getByTestId('export-download')))
    expect(downloadExport.mock.calls.map(([asked]) => asked)).toEqual([url])
    await waitFor(() => expect(screen.queryByTestId('export-sheet')).toBeNull())
  })

  it.each(['draft', 'pending_approval'] as const)('has nothing to download yet (%s)', (status) => {
    show(status)
    openMenu()
    expect(screen.queryByTestId('initiative-export-participants')).toBeNull()
  })
})
