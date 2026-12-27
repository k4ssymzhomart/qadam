import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Health } from '@/features/admin/health'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'

// The card of /admin that says whether the operator has something to do, and what (P7-S20, P7 §6).
vi.mock('next-intl/server', async () => {
  const { createTranslator } = await import('next-intl')
  return {
    getLocale: async () => 'ru',
    getTranslations: async (namespace: string) =>
      createTranslator({ locale: 'ru', messages: ru, namespace: namespace as 'admin.health' }),
  }
})
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const { HealthView } = await import('@/components/admin/health-card')

const AT = '2026-12-27T01:00:00Z' // 06:00 in Almaty
const TASKS = [
  'keepalive',
  'telegram_flush',
  'account_deletion',
  'orphans',
  'staff_nudges',
  'evening',
  'reminders_2h',
  'digest',
] as const
const good = (): Health => ({
  warning: false,
  jobs: TASKS.map((task) => ({ task, lastRunAt: AT, late: false })),
  telegram: { linked: 1240, blocked: 12, pending: 3, failed24h: 1, lastBotActivity: AT },
  webhook: { state: 'set', pendingUpdates: 0, lastErrorAt: null },
  errors: { count: 4, many: false },
  storage: { bytes: 182 * 1024 * 1024, much: false },
})
let health: Health | null
const show = async () => renderWithIntl(await HealthView({ health }))
const card = () => screen.getByTestId('admin-health')
/** Spaces of numbers and dates are not always the ordinary one */
const text = (element: HTMLElement) => element.textContent!.replace(/\s/g, ' ')
const amber = () => [...card().querySelectorAll('li.text-warning-ink')].map((line) => text(line as HTMLElement))

beforeEach(() => {
  health = good()
  refresh.mockClear()
})

describe('the health card', () => {
  it('a good day: one glance is enough, the numbers stand below', async () => {
    await show()
    expect(card().dataset.state).toBe('ok')
    expect(text(within(card()).getByRole('status'))).toBe('Всё работаетСейчас ничего делать не нужно.')
    expect(amber()).toEqual([])
    for (const line of [
      'Ошибок за сутки: 4',
      'Файлы: 182 МБ',
      'Telegram: связано 1 240, в очереди 3, ошибок за сутки 1',
      'Заблокировали бота: 12',
      'Последнее сообщение боту: 27 дек., 06:00',
      'Вебхук: в очереди 0, ошибок нет',
      'Поддержка базы: 27 дек., 06:00',
      'Воскресная подборка: 27 дек., 06:00',
    ])
      expect(text(card())).toContain(line)
    expect(screen.getAllByTestId('admin-health-job').map((job) => job.dataset.task)).toEqual([...TASKS])
  })

  it('names everything that has to be done and how, and marks where it comes from', async () => {
    const { jobs, ...rest } = good()
    health = {
      ...rest,
      warning: true,
      jobs: jobs.map((job) =>
        job.task === 'keepalive'
          ? { ...job, late: true }
          : job.task === 'evening'
            ? { ...job, lastRunAt: null, late: true }
            : job,
      ),
      webhook: { state: 'missing' },
      errors: { count: 1204, many: true },
      storage: { bytes: 731 * 1024 * 1024, much: true },
    }
    await show()
    expect(card().dataset.state).toBe('warning')
    expect(within(card()).getByRole('status').textContent).toMatch(/^Нужно проверить/)
    expect(within(screen.getByTestId('admin-health-todo')).getAllByRole('listitem').map(text)).toEqual([
      'Бот не получает сообщения: вебхук не подключён. Подключите его по инструкции владельца, раздел 6.',
      'Не запускались за последние сутки: Поддержка базы, Вечерние напоминания. Проверьте расписание в Vercel.',
      'Ошибок больше обычного: 1 204 за сутки. Посмотрите журнал в Vercel.',
      'Файлы занимают 731 МБ из 1 ГБ бесплатного тарифа Supabase. Освободите место или смените тариф.',
    ])
    expect(amber()).toEqual([
      'Ошибок за сутки: 1 204',
      'Файлы: 731 МБ',
      'Вебхук не подключён',
      'Поддержка базы: 27 дек., 06:00',
      'Вечерние напоминания: ещё не запускалась',
    ])
  })

  it('one thing to do is one line', async () => {
    health = { ...good(), warning: true, errors: { count: 21, many: true } }
    await show()
    expect(within(screen.getByTestId('admin-health-todo')).getAllByRole('listitem')).toHaveLength(1)
    expect(amber()).toEqual(['Ошибок за сутки: 21'])
  })

  it.each<[string, Health['webhook'], string]>([
    [
      'the last error',
      { state: 'set', pendingUpdates: 14, lastErrorAt: AT },
      'Вебхук: в очереди 14, последняя ошибка 27 дек., 06:00',
    ],
    ['no answer', { state: 'unavailable' }, 'Telegram не ответил, вебхук не проверен.'],
  ])('the webhook, %s: said, but nothing to do', async (_, webhook, line) => {
    health = { ...good(), webhook }
    await show()
    expect(card().dataset.state).toBe('ok')
    expect(text(card())).toContain(line)
  })

  it('without a bot there is nothing to say about its messages, unless people are linked', async () => {
    const { telegram } = good()
    health = { ...good(), webhook: { state: 'off' }, telegram: { ...telegram, linked: 0, lastBotActivity: null } }
    const { unmount } = await show()
    expect(text(card())).toContain('Telegram не подключён')
    expect(text(card())).not.toMatch(/связано|Заблокировали|Последнее сообщение/)
    unmount()
    health = { ...good(), webhook: { state: 'off' } }
    await show()
    expect(text(card())).toMatch(/Telegram не подключён.*связано 1 240/)
  })

  it('without numbers it says so and reads the page again on request', async () => {
    health = null
    await show()
    expect(card().dataset.state).toBe('unavailable')
    expect(text(card())).toContain('Данные сейчас недоступны.')
    fireEvent.click(screen.getByTestId('admin-health-retry'))
    expect(refresh).toHaveBeenCalledOnce()
  })
})
