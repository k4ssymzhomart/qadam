import { act, fireEvent, screen, within } from '@testing-library/react'
import { useState, type ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AttendanceRow } from '@/components/volunteer/attendance-row'
import type { AttendanceRowData } from '@/features/attendance/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

const t = ru.attendance.board
type Props = ComponentProps<typeof AttendanceRow>
const data = (over: Partial<AttendanceRowData> = {}): AttendanceRowData => ({
  signupId: 's-1',
  userId: 'u-1',
  name: 'Аружан Садыкова',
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
const show = (over: Partial<AttendanceRowData> = {}, props: Partial<Props> = {}) => {
  const calls = { onToggle: vi.fn(), onChangeHours: vi.fn(), onUnmark: vi.fn() }
  renderWithIntl(
    <ul>
      <AttendanceRow row={data(over)} {...calls} {...props} />
    </ul>,
  )
  return calls
}
const toggle = () => screen.getByTestId('attendance-toggle')
const openMenu = () => {
  fireEvent.click(screen.getByTestId('attendance-row-menu'))
  return within(screen.getByRole('menu')).getAllByRole('menuitem')
}

// the menu as a popover; as a sheet it is the kit's own test
beforeEach(() => {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: query.includes('min-width'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
})

describe('AttendanceRow (docs/02 §5.7.17)', () => {
  it('not marked: the chip asks to mark, with the name for screen readers, and there is no menu', () => {
    const { onToggle } = show()
    const row = screen.getByTestId('attendance-row')
    expect([row.tagName, row.dataset.id, row.dataset.status]).toEqual(['LI', 's-1', 'registered'])
    expect(textOf(row)).toContain('9 класс')
    expect(toggle().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: 'Отметить: Аружан Садыкова' })).toBe(toggle())
    expect(screen.queryByTestId('attendance-row-menu')).toBeNull()
    fireEvent.click(toggle())
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('marked: the time, and a press takes the mark back', () => {
    const { onToggle } = show(marked)
    expect(toggle().getAttribute('aria-pressed')).toBe('true')
    expect(textOf(toggle())).toContain(t.marked)
    expect(screen.getByText('10:02')).not.toBeNull()
    fireEvent.click(toggle())
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('shows hours that differ from the action, only while marked', () => {
    show({ ...marked, hours: 2.5, hoursChanged: true })
    expect(textOf(screen.getByTestId('attendance-row'))).toContain('9 класс · +2,5 ч')
  })
  it('no hours without a mark', () => {
    show({ hours: 2.5, hoursChanged: true })
    expect(textOf(screen.getByTestId('attendance-row'))).not.toContain('+2,5')
  })

  it('pending: the chip already shows the answer, is busy and ignores more presses', () => {
    const { onToggle } = show(marked, { pending: true })
    expect(toggle().getAttribute('aria-pressed')).toBe('true')
    expect(toggle().getAttribute('aria-busy')).toBe('true')
    fireEvent.click(toggle())
    expect(onToggle).not.toHaveBeenCalled()
  })

  it('disabled: stays reachable, says why and does nothing', () => {
    const helper = 'Отмечать можно за час до начала.'
    const { onToggle } = show(marked, { disabled: true, helper, describedBy: 'window-note' })
    expect(toggle().getAttribute('aria-disabled')).toBe('true')
    expect((toggle() as HTMLButtonElement).disabled).toBe(false)
    const [own, page] = toggle().getAttribute('aria-describedby')!.split(' ')
    expect(textOf(document.getElementById(own!))).toBe(helper)
    expect(page).toBe('window-note')
    fireEvent.click(toggle())
    expect(onToggle).not.toHaveBeenCalled()
  })

  it('confirmed: a pill instead of the chip; hours can still be corrected, the mark cannot be taken back', () => {
    show({ ...marked, confirmed: true })
    expect(screen.queryByTestId('attendance-toggle')).toBeNull()
    const pill = screen.getByText(ru.volunteer.confirmed).closest('[data-tone]')
    expect(pill?.getAttribute('data-tone')).toBe('success')
    expect(openMenu().map(textOf)).toEqual([t.changeHours])
  })

  it('did not come: a pill and no menu', () => {
    show({ status: 'no_show', confirmed: true })
    expect(screen.getByText(ru.volunteer.status.no_show)).not.toBeNull()
    expect(screen.queryByTestId('attendance-toggle')).toBeNull()
    expect(screen.queryByTestId('attendance-row-menu')).toBeNull()
  })

  it('the menu changes the hours or takes the mark back', () => {
    const { onChangeHours, onUnmark } = show(marked)
    const items = openMenu()
    expect(items.map(textOf)).toEqual([t.changeHours, t.unmark])
    fireEvent.click(items[0]!)
    expect(onChangeHours).toHaveBeenCalledTimes(1)
    fireEvent.click(openMenu()[1]!)
    expect(onUnmark).toHaveBeenCalledTimes(1)
  })

  it('coordinators get the chip and no menu', () => {
    show(marked, { onChangeHours: undefined, onUnmark: undefined })
    expect(toggle()).not.toBeNull()
    expect(screen.queryByTestId('attendance-row-menu')).toBeNull()
  })

  it('the focus moves to the chip when «Убрать отметку» takes the menu away', () => {
    function List() {
      const [present, setPresent] = useState(true)
      return (
        <AttendanceRow
          as="div"
          row={data(present ? marked : {})}
          onToggle={setPresent}
          onUnmark={() => setPresent(false)}
        />
      )
    }
    renderWithIntl(<List />)
    act(() => screen.getByTestId('attendance-row-menu').focus())
    fireEvent.click(openMenu()[0]!)
    expect(screen.queryByTestId('attendance-row-menu')).toBeNull()
    expect(document.activeElement).toBe(toggle())
    expect(textOf(toggle())).toBe(t.mark)
  })

  it("shows the student's message when there is one", () => {
    show({ ...marked, dispute: 'Часы не те' })
    expect(textOf(screen.getByRole('status'))).toContain('Сообщение об ошибке: Часы не те')
  })
})
