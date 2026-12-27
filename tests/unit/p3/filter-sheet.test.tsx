import { act, fireEvent, screen, within } from '@testing-library/react'
import { useState, type ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Chip } from '@/components/ui/chip'
import { FilterBar } from '@/components/ui/filter-bar'
import { FilterGroup, FilterSheet } from '@/components/ui/filter-sheet'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

const labels = { reset: 'Сбросить', show: (n: number | '…') => `Показать ${n}` }
type SheetProps = ComponentProps<typeof FilterSheet>
const sheet = (props: Partial<SheetProps> = {}) => {
  const calls = { onClose: vi.fn(), onReset: vi.fn(), onShow: vi.fn() }
  renderWithIntl(
    <FilterSheet
      open
      count={12}
      labels={labels}
      showTestId="show"
      resetTestId="reset"
      data-testid="sheet"
      {...calls}
      {...props}
    >
      <FilterGroup legend="Дата" selection="single">
        <Chip as="radio" name="date" value="any" label="Любая" defaultChecked />
        <Chip as="radio" name="date" value="today" label="Сегодня" />
      </FilterGroup>
      <FilterGroup legend="Формат" selection="multi">
        <Chip label="Онлайн" />
      </FilterGroup>
    </FilterSheet>,
  )
  return calls
}

describe('FilterSheet (docs/02 §5.7.14)', () => {
  it('is titled, and its groups are named by their legends', () => {
    sheet()
    const dialog = screen.getByRole('dialog', { name: ru.ui.filters })
    expect(within(dialog).getAllByRole('radio')).toHaveLength(2)
    expect(within(dialog).getByRole('radiogroup', { name: 'Дата' })).not.toBeNull()
    expect(within(dialog).getByRole('group', { name: 'Формат' })).not.toBeNull()
  })

  it('has one ink action with the count and a ghost that resets', () => {
    const { onShow, onReset, onClose } = sheet()
    const show = screen.getByTestId('show')
    expect(textOf(show)).toBe('Показать 12')
    expect(show.dataset.variant).toBe('ink')
    expect(screen.getByTestId('reset').dataset.variant).toBe('ghost')
    fireEvent.click(show)
    expect(onShow).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('reset'))
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled() // resetting keeps the sheet open
  })

  it('while the results are counted: «…», busy, and still pressable', () => {
    const { onShow } = sheet({ count: null })
    const show = screen.getByTestId('show')
    expect(textOf(show)).toBe('Показать …')
    expect(show.getAttribute('aria-busy')).toBe('true')
    expect(textOf(screen.getByRole('status'))).toBe('')
    fireEvent.click(show)
    expect(onShow).toHaveBeenCalledTimes(1)
  })

  it('says it in the words of the screen when the count is no total', () => {
    sheet({ count: 50, labels: { ...labels, show: (n) => `Показать ${n}+`, found: (n) => `${n}+ учеников` } })
    expect(textOf(screen.getByRole('status'))).toBe('50+ учеников')
    expect(textOf(screen.getByTestId('show'))).toBe('Показать 50+')
  })

  it('says the count politely, also when it is zero', () => {
    sheet({ count: 0 })
    expect(textOf(screen.getByRole('status'))).toBe('Найдено: 0')
    expect(textOf(screen.getByTestId('show'))).toBe('Показать 0')
  })

  it('asks to close on Esc', () => {
    const { onClose } = sheet()
    fireEvent(screen.getByTestId('sheet'), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('FilterBar (docs/02 §5.7.13)', () => {
  function Bar({ onOpen = () => {} }: { onOpen?: () => void }) {
    const [week, setWeek] = useState(false)
    const [category, setCategory] = useState(true)
    return (
      <FilterBar
        legend="Быстрые фильтры"
        onOpenFilters={onOpen}
        activeCount={Number(week) + Number(category)}
        triggerTestId="trigger"
        active={category ? [{ key: 'c', label: 'Экология', onRemove: () => setCategory(false) }] : []}
        toggles={[{ key: 'w', label: 'Эта неделя', selected: week, onToggle: () => setWeek(!week), testId: 'week' }]}
        data-testid="bar"
      />
    )
  }

  it('opens the sheet from the trigger, which says how many filters are set', () => {
    const onOpen = vi.fn()
    renderWithIntl(<Bar onOpen={onOpen} />)
    expect(screen.getByRole('group', { name: 'Быстрые фильтры' })).not.toBeNull()
    expect(textOf(screen.getByTestId('trigger'))).toContain('1')
    fireEvent.click(screen.getByTestId('trigger'))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('a quick filter is a toggle', () => {
    renderWithIntl(<Bar />)
    expect(screen.getByTestId('week').getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByTestId('week'))
    expect(screen.getByTestId('week').getAttribute('aria-pressed')).toBe('true')
    expect(textOf(screen.getByTestId('trigger'))).toContain('2')
  })

  it('a set filter is taken off in one tap, and the focus stays in the row', () => {
    renderWithIntl(<Bar />)
    const chip = screen.getByRole('button', { name: /Экология/ })
    act(() => chip.focus())
    fireEvent.click(chip)
    expect(screen.queryByRole('button', { name: /Экология/ })).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('trigger'))
  })

  it('draws its line only while it sticks', () => {
    renderWithIntl(<Bar />)
    const bar = screen.getByTestId('bar')
    const scroll = (y: number) => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
      fireEvent.scroll(window)
    }
    expect(bar.dataset.stuck).toBeUndefined()
    scroll(200) // jsdom has no layout: every rectangle starts at 0
    expect(bar.dataset.stuck).toBe('true')
    scroll(0)
    expect(bar.dataset.stuck).toBeUndefined()
  })
})
