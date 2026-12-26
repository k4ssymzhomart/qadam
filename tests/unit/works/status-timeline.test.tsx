import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusTimeline } from '@/components/ui/status-timeline'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

const show = () => {
  renderWithIntl(
    <StatusTimeline
      aria-label="Этапы"
      items={[
        { key: 'registration', title: 'Регистрация команд', date: 'до 18 дек., 18:00' },
        { key: 'start', title: 'Старт', date: '20 дек., 09:00', tone: 'success', state: 'now' },
        { key: 'results', title: 'Итоги', state: 'next' },
      ]}
    />,
  )
  return within(screen.getByRole('list', { name: 'Этапы' })).getAllByRole('listitem')
}
const dot = (item: HTMLElement) => item.querySelector('.rounded-full')!.className

describe('StatusTimeline (docs/02 §5.6.15)', () => {
  it('is an ordered list in the given order, every item with its full text', () => {
    const items = show()
    expect(screen.getByRole('list').tagName).toBe('OL')
    expect(items.map(textOf)).toEqual([
      'Регистрация команддо 18 дек., 18:00',
      'Старт20 дек., 09:00',
      'Итоги (впереди)', // no colour and no shape alone says that it lies ahead
    ])
    expect(items.map((item) => item.dataset.id)).toEqual(['registration', 'start', 'results'])
  })

  it('marks the current step and draws what lies ahead as a hollow dot', () => {
    const items = show()
    expect(items.map((item) => item.getAttribute('aria-current'))).toEqual([null, 'step', null])
    expect(items.map((item) => item.dataset.state)).toEqual(['done', 'now', 'next'])
    expect(items.map((item) => dot(item).match(/\bbg-[\w-]+/)?.[0])).toEqual(['bg-violet', 'bg-success-ink', undefined])
    expect(dot(items[2]!)).toContain('border-gray')
  })

  it('joins the dots, except after the last one', () => {
    expect(show().map((item) => item.querySelectorAll('.bg-line').length)).toEqual([1, 1, 0])
  })
})
