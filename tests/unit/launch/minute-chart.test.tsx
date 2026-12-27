import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MinuteChart } from '@/components/launch/minute-chart'
import { ConnectionChip } from '@/components/qr/connection-chip'
import { renderWithIntl } from '../render'

describe('MinuteChart (docs/04 §12.2)', () => {
  const NOW = '2026-12-28T06:41:20.500Z' // 11:41 in Almaty
  const draw = (rows: { minute: string; n: number }[]) => {
    renderWithIntl(<MinuteChart rows={rows} now={NOW} />)
    const chart = screen.getByRole('img')
    return { chart, columns: [...chart.firstElementChild!.children] as HTMLElement[] }
  }

  it('has a column for each of the minutes and says the same in numbers', () => {
    const { chart, columns } = draw([
      { minute: '2026-12-28T06:11:00+00:00', n: 4 }, // the first minute that thirty minutes back still touch
      { minute: '2026-12-28T06:20:00+00:00', n: 16 },
      { minute: '2026-12-28T06:41:00+00:00', n: 8 },
    ])
    expect(columns).toHaveLength(31)
    const label = 'С 11:11 до 11:41 выдано купонов: 28. Больше всего за минуту: 16, в 11:20.'
    expect(chart.getAttribute('aria-label')).toBe(label)
    expect(within(chart).getByText(label)).toBeTruthy()
    const bars = columns.flatMap((column, index) =>
      column.firstElementChild ? [[index, column.title, (column.firstElementChild as HTMLElement).style.height]] : [],
    )
    expect(bars).toEqual([
      [0, '11:11 · 4', '25%'],
      [9, '11:20 · 16', '100%'],
      [30, '11:41 · 8', '50%'],
    ])
  })

  it('says it when nothing went out, and leaves out what is older', () => {
    const { chart, columns } = draw([{ minute: '2026-12-28T06:10:00+00:00', n: 9 }])
    expect(chart.getAttribute('aria-label')).toBe('За последние 30 минут купонов не выдавали.')
    expect(columns.every((column) => column.childElementCount === 0)).toBe(true)
  })
})

describe('ConnectionChip (docs/04 §4.7)', () => {
  it.each([
    [180.4, false, 'bg-success', '180 мс'],
    [599.9, false, 'bg-success', '600 мс'],
    [600, false, 'bg-warning', '600 мс'],
    [1_499, false, 'bg-warning', '1499 мс'],
    [1_500, false, 'bg-danger', '1500 мс'],
    [180, true, 'bg-danger', '180 мс'],
    [null, true, 'bg-danger', '—'],
  ])('%s ms, failed: %s', (ms, failed, dot, shown) => {
    const { container } = renderWithIntl(<ConnectionChip ms={ms} failed={failed} />)
    expect(container.querySelector(`.${dot}`)).toBeTruthy()
    expect(container.querySelector('[aria-hidden]')!.textContent).toBe(shown)
    // the colour in words, for those who do not see it
    const words = container.querySelector('p')!.lastElementChild!.textContent!
    expect(words.length).toBeGreaterThan(5)
    expect(words).not.toBe(shown)
  })

  it('is not there before the first scan', () => {
    expect(renderWithIntl(<ConnectionChip ms={null} />).container.childElementCount).toBe(0)
  })
})
