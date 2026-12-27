import { act, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveCounter } from '@/components/ui/live-counter'
import { inIntl, renderWithIntl } from '../render'

const counter = (value: number | null) => inIntl(<LiveCounter value={value} label="Регистраций" data-testid="n" />)
const text = () => screen.getByTestId('n').textContent
const rolling = () => [...document.querySelectorAll<HTMLElement>('[data-upper]')].map((d) => ({ ...d.dataset }))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('LiveCounter (docs/02 §5.6.18)', () => {
  it('writes the number with its label and says changes only when asked to', () => {
    renderWithIntl(
      <>
        <LiveCounter value={198} label="Купонов выдано" suffix="из 300" aria-live="polite" data-testid="polite" />
        <LiveCounter value={null} suffix="мс" aria-live="off" data-testid="none" />
      </>,
    )
    const polite = screen.getByTestId('polite')
    expect(polite.textContent).toBe('198из 300Купонов выдано')
    expect(polite.getAttribute('aria-live')).toBe('polite')
    expect(polite.getAttribute('aria-atomic')).toBe('true')
    const none = screen.getByTestId('none')
    expect(none.textContent).toBe('—мс')
    expect(none.getAttribute('aria-live')).toBe('off')
    expect(none.hasAttribute('aria-atomic')).toBe(false)
  })

  it('groups thousands as the language does', () => {
    renderWithIntl(<LiveCounter value={1234567} data-testid="ru" />)
    expect(screen.getByTestId('ru').textContent).toBe('1\u00a0234\u00a0567')
    render(
      <NextIntlClientProvider locale="en" messages={{}} timeZone="Asia/Almaty">
        <LiveCounter value={1240} data-testid="en" />
      </NextIntlClientProvider>,
    )
    expect(screen.getByTestId('en').textContent).toBe('1,240')
  })

  it('is the new number from the first moment, while only the digits that changed roll', () => {
    const { rerender } = render(counter(198))
    expect(rolling()).toEqual([])
    rerender(counter(199))
    expect(text()).toBe('199Регистраций')
    expect(rolling()).toEqual([{ upper: '8', lower: '9' }])
    // the second number comes before the first has settled
    rerender(counter(203))
    expect(text()).toBe('203Регистраций')
    expect(rolling()).toEqual([
      { upper: '1', lower: '2' },
      { upper: '9', lower: '0' },
      { upper: '9', lower: '3' },
    ])
    act(() => vi.advanceTimersByTime(1_000))
    expect(rolling()).toEqual([])
    expect(text()).toBe('203Регистраций')
  })

  it('rolls down when the number falls, and grows by a digit', () => {
    const { rerender } = render(counter(100))
    rerender(counter(99))
    expect(rolling()).toEqual([
      { upper: '9', lower: '0' },
      { upper: '9', lower: '0' },
    ])
    rerender(counter(100))
    expect(rolling()).toEqual([
      { upper: '', lower: '1' },
      { upper: '9', lower: '0' },
      { upper: '9', lower: '0' },
    ])
  })

  it('does not roll out of nothing or into nothing', () => {
    const { rerender } = render(counter(null))
    rerender(counter(12))
    expect(rolling()).toEqual([])
    rerender(counter(null))
    expect(rolling()).toEqual([])
    expect(text()).toBe('—Регистраций')
  })
})
