import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Checkbox } from '@/components/ui/checkbox'
import { Chip } from '@/components/ui/chip'
import { ChipGroup } from '@/components/ui/chip-group'
import { NumberTile } from '@/components/ui/number-tile'
import { SearchField } from '@/components/ui/search-field'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { StepProgress } from '@/components/ui/step-progress'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { Toggle } from '@/components/ui/toggle'
import { inIntl, renderWithIntl } from '../render'

const FORMATS = [
  { value: 'offline', label: 'Офлайн' },
  { value: 'online', label: 'Онлайн' },
  { value: 'hybrid', label: 'Гибрид' },
]

function Segmented({ semantics }: { semantics: 'tabs' | 'radio' }) {
  const [value, setValue] = useState('offline')
  return (
    <SegmentedControl
      semantics={semantics}
      aria-label="Формат"
      panelId="format-panel"
      options={FORMATS}
      value={value}
      onChange={setValue}
    />
  )
}

const asInput = (el: HTMLElement) => el as HTMLInputElement

describe('SegmentedControl', () => {
  it('radio: a radiogroup of native radios; arrow keys move selection and focus', () => {
    renderWithIntl(<Segmented semantics="radio" />)
    const group = screen.getByRole('radiogroup', { name: 'Формат' })
    const radios = within(group).getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(radios.every((r) => r.tagName === 'INPUT')).toBe(true)
    expect(asInput(screen.getByRole('radio', { name: 'Офлайн' })).checked).toBe(true)

    const first = screen.getByRole('radio', { name: 'Офлайн' })
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    const online = screen.getByRole('radio', { name: 'Онлайн' })
    expect(asInput(online).checked).toBe(true)
    expect(asInput(first).checked).toBe(false)
    expect(document.activeElement).toBe(online)

    // Wraps from the first option to the last.
    fireEvent.keyDown(online, { key: 'ArrowLeft' })
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Офлайн' }), { key: 'ArrowLeft' })
    const hybrid = screen.getByRole('radio', { name: 'Гибрид' })
    expect(asInput(hybrid).checked).toBe(true)
    expect(document.activeElement).toBe(hybrid)
  })

  it('tabs: tablist with aria-selected, roving tabindex and arrow keys', () => {
    renderWithIntl(<Segmented semantics="tabs" />)
    screen.getByRole('tablist', { name: 'Формат' })
    const offline = screen.getByRole('tab', { name: 'Офлайн' })
    expect(offline.getAttribute('aria-selected')).toBe('true')
    expect(offline.tabIndex).toBe(0)
    expect(offline.getAttribute('aria-controls')).toBe('format-panel')
    expect(offline.id).toBe('format-panel-tab-offline')
    expect(screen.getByRole('tab', { name: 'Онлайн' }).tabIndex).toBe(-1)

    offline.focus()
    fireEvent.keyDown(offline, { key: 'ArrowRight' })
    const online = screen.getByRole('tab', { name: 'Онлайн' })
    expect(online.getAttribute('aria-selected')).toBe('true')
    expect(online.tabIndex).toBe(0)
    expect(offline.tabIndex).toBe(-1)
    expect(document.activeElement).toBe(online)

    fireEvent.keyDown(online, { key: 'End' })
    expect(screen.getByRole('tab', { name: 'Гибрид' }).getAttribute('aria-selected')).toBe('true')
  })
})

describe('Toggle', () => {
  it('is a button with role="switch" whose aria-checked flips on click', () => {
    const onCheckedChange = vi.fn()
    renderWithIntl(<Toggle label="Звук" onCheckedChange={onCheckedChange} />)
    const toggle = screen.getByRole('switch', { name: 'Звук' })
    expect(toggle.tagName).toBe('BUTTON')
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(onCheckedChange).toHaveBeenLastCalledWith(true)
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(onCheckedChange).toHaveBeenLastCalledWith(false)
  })
})

describe('StepProgress', () => {
  it('exposes the step as a progressbar', () => {
    renderWithIntl(<StepProgress total={6} current={2} tone="onViolet" />)
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuemin')).toBe('1')
    expect(bar.getAttribute('aria-valuemax')).toBe('6')
    expect(bar.getAttribute('aria-valuenow')).toBe('2')
    expect(bar.getAttribute('aria-valuetext')).toBe('Шаг 2 из 6')
    expect(bar.children).toHaveLength(6)
  })
})

describe('TextField', () => {
  it('links an error through aria-invalid and aria-describedby', () => {
    renderWithIntl(
      <TextField label="Почта" name="email" hint="Только для входа" error="Введите почту в формате name@example.com" />,
    )
    const input = screen.getByRole('textbox', { name: 'Почта' })
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    expect(ids.length).toBeGreaterThan(0)
    const described = ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
    expect(described).toContain('Введите почту в формате name@example.com')
    expect(screen.queryByText('Только для входа')).toBeNull()
  })

  it('has no aria-invalid without an error and marks optional fields', () => {
    renderWithIntl(<TextField label="Отчество" optional />)
    const input = screen.getByRole('textbox', { name: 'Отчество (необязательно)' })
    expect(input.hasAttribute('aria-invalid')).toBe(false)
  })

  it('toggles password visibility with an aria-pressed button', () => {
    renderWithIntl(<TextField label="Пароль" type="password" autoComplete="current-password" />)
    const input = screen.getByLabelText('Пароль')
    expect(input.getAttribute('type')).toBe('password')
    const show = screen.getByRole('button', { name: 'Показать пароль' })
    expect(show.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(show)
    expect(input.getAttribute('type')).toBe('text')
    const hide = screen.getByRole('button', { name: 'Скрыть пароль' })
    expect(hide.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(hide)
    expect(input.getAttribute('type')).toBe('password')
  })
})

describe('TextArea', () => {
  it('shows the counter and turns it danger past the soft limit', () => {
    renderWithIntl(<TextArea label="Описание" counter={10} defaultValue="Сбор макулатуры" />)
    const area = screen.getByRole('textbox', { name: 'Описание' })
    expect(area.tagName).toBe('TEXTAREA')
    const visible = screen.getByText('15 / 10', { selector: '[aria-hidden="true"]' })
    expect(visible.className).toContain('text-danger-ink')
    fireEvent.change(area, { target: { value: 'Субботник' } })
    expect(screen.getByText('9 / 10', { selector: '[aria-hidden="true"]' }).className).toContain('text-muted')
  })
})

describe('Checkbox', () => {
  it('is a real checkbox and the whole row toggles it', () => {
    renderWithIntl(<Checkbox label="Взрослый будет на месте" name="adult" />)
    const box = asInput(screen.getByRole('checkbox', { name: 'Взрослый будет на месте' }))
    expect(box.tagName).toBe('INPUT')
    expect(box.type).toBe('checkbox')
    expect(box.checked).toBe(false)
    fireEvent.click(screen.getByText('Взрослый будет на месте'))
    expect(box.checked).toBe(true)
  })

  it('sets the indeterminate DOM property', () => {
    renderWithIntl(<Checkbox label="Все ученики" indeterminate checked={false} onChange={() => {}} />)
    expect(asInput(screen.getByRole('checkbox', { name: 'Все ученики' })).indeterminate).toBe(true)
  })
})

/** Results "arrive" when the debounced query does, like a page that fetches on onDebouncedChange. */
function SearchHarness({ onDebouncedChange }: { onDebouncedChange: (value: string) => void }) {
  const [count, setCount] = useState<number>()
  return (
    <SearchField
      resultCount={count}
      onDebouncedChange={(value) => {
        onDebouncedChange(value)
        setCount(value ? 12 : undefined)
      }}
    />
  )
}

describe('SearchField', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is a search form, debounces by 300 ms and announces the result count', () => {
    vi.useFakeTimers()
    const onDebouncedChange = vi.fn()
    renderWithIntl(<SearchHarness onDebouncedChange={onDebouncedChange} />)
    screen.getByRole('search')
    const input = screen.getByRole('searchbox', { name: 'Поиск' })
    expect(input.getAttribute('enterkeyhint')).toBe('search')
    expect(screen.getByRole('status').textContent).toBe('')

    fireEvent.change(input, { target: { value: 'эко' } })
    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(onDebouncedChange).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onDebouncedChange).toHaveBeenCalledExactlyOnceWith('эко')
    expect(screen.getByRole('status').textContent).toBe('Найдено: 12')

    // Submitting the same query does not repeat it; clearing sends '' at once and hides the clear button.
    fireEvent.submit(screen.getByRole('search'))
    expect(onDebouncedChange).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Очистить' }))
    expect(onDebouncedChange).toHaveBeenLastCalledWith('')
    expect(asInput(input).value).toBe('')
    expect(document.activeElement).toBe(input)
    expect(screen.queryByRole('button', { name: 'Очистить' })).toBeNull()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(onDebouncedChange).toHaveBeenCalledTimes(2)
  })
})

describe('Stepper', () => {
  it('uses a native number input and disables the buttons at the bounds', () => {
    const onChange = vi.fn()
    renderWithIntl(<Stepper label="Часов за участие" min={1} max={3} defaultValue={2} onChange={onChange} unit="ч" />)
    const input = asInput(screen.getByRole('spinbutton', { name: 'Часов за участие' }))
    expect(input.type).toBe('number')
    expect(input.inputMode).toBe('numeric')
    const plus = screen.getByRole('button', { name: 'Увеличить' }) as HTMLButtonElement
    fireEvent.click(plus)
    expect(input.value).toBe('3')
    expect(onChange).toHaveBeenLastCalledWith(3)
    expect(plus.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Уменьшить' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps a number that was typed before the scripts were there, inside its bounds', () => {
    for (const [typed, kept, told] of [
      ['12', '12', 12],
      ['99', '20', 20],
      ['', '3', undefined],
    ] as const) {
      const onChange = vi.fn()
      const ui = inIntl(<Stepper label="Мест" min={1} max={20} defaultValue={3} onChange={onChange} />)
      const container = document.createElement('div')
      document.body.append(container)
      container.innerHTML = renderToString(ui)
      container.querySelector('input')!.value = typed
      const { unmount } = render(ui, { container, hydrate: true })
      expect(container.querySelector('input')!.value).toBe(kept)
      expect(onChange.mock.lastCall?.[0]).toBe(told)
      unmount()
      container.remove()
    }
  })
})

describe('Chip and ChipGroup', () => {
  it('names removable and filter-trigger chips from the ui namespace', () => {
    renderWithIntl(
      <ChipGroup selection="none" legend="Активные фильтры">
        <Chip removable label="Офлайн" />
        <Chip as="filterTrigger" count={2} />
      </ChipGroup>,
    )
    screen.getByRole('group', { name: 'Активные фильтры' })
    screen.getByRole('button', { name: 'Убрать фильтр «Офлайн»' })
    const trigger = screen.getByRole('button', { name: /Фильтры/ })
    expect(trigger.textContent).toContain('2')
  })

  it('single selection is a radiogroup of radio chips; toggles use aria-pressed', () => {
    renderWithIntl(
      <>
        <ChipGroup selection="single" legend="Раздел">
          <Chip as="radio" name="section" value="all" label="Все" defaultChecked />
          <Chip as="radio" name="section" value="works" label="Работы" />
        </ChipGroup>
        <Chip label="Есть места" selected />
      </>,
    )
    const group = screen.getByRole('radiogroup', { name: 'Раздел' })
    expect(within(group).getAllByRole('radio')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Есть места' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('a picker opens the values of one filter: it is no switch, and its name holds the filter and the choice', () => {
    renderWithIntl(
      <>
        <Chip as="picker" label="Класс" aria-haspopup="menu" />
        <Chip as="picker" label="9 класс" aria-label="Класс: 9 класс" selected aria-haspopup="menu" />
      </>,
    )
    for (const name of ['Класс', 'Класс: 9 класс']) {
      const chip = screen.getByRole('button', { name })
      expect(chip.getAttribute('aria-haspopup')).toBe('menu')
      expect(chip.getAttribute('aria-pressed')).toBeNull()
    }
  })
})

describe('NumberTile', () => {
  it('is a radio named by ariaLabel', () => {
    renderWithIntl(<NumberTile value={5} ariaLabel="Оценка 5" name="mark" defaultChecked />)
    const radio = asInput(screen.getByRole('radio', { name: 'Оценка 5' }))
    expect(radio.value).toBe('5')
    expect(radio.checked).toBe(true)
  })
})
