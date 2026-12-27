import { render, screen, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { AdminStats } from '@/features/stats/components/admin-stats'
import { PortalCounters } from '@/features/stats/components/portal-counters'
import { StatsView } from '@/features/stats/components/stats-view'
import type { SchoolStats } from '@/features/stats/types'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'

// The numbers of the school, of every school on /admin and on the portal (P5-S15, P5-S18) [F5.3]
const stats: SchoolStats = {
  totals: {
    students: 1240,
    teachers: 41,
    participants: 312,
    volunteer_hours: 1874.5,
    initiatives: 32,
    projects: 61,
    research: 24,
    certificates: 402,
    hackathons: 3,
  },
  active: { dau: 58, wau: 214, mau: 389 },
  queues: { works: 4, teachers: 1, students: 7, proposals: 2, reports: 5 },
}
/** The label is read before the number, though it stands under it */
const tiles = (names: string[], place = screen.getByTestId('school-stats')) =>
  names.map((name) => textOf(within(place).getByTestId(`stat-tile-${name}`)))

describe('«Статистика» of the school', () => {
  it('shows every number that is counted, written as people write them here', () => {
    renderWithIntl(<StatsView stats={stats} />)
    expect(tiles(['students', 'teachers', 'participants', 'volunteer_hours', 'initiatives'])).toEqual([
      'Ученики1 240',
      'Учителя41',
      'Участники312',
      'Часы волонтёрства1 874,5',
      'Акции32',
    ])
    expect(tiles(['projects', 'research', 'certificates', 'hackathons'])).toEqual([
      'Проекты61',
      'Ресерчи24',
      'Грамоты402',
      'Хакатоны3',
    ])
    expect(tiles(['dau', 'wau', 'mau'])).toEqual(['Активны сегодня58', 'За 7 дней214', 'За 30 дней389'])
    expect(screen.getAllByRole('heading', { level: 2 }).map(textOf)).toEqual([
      ru.stats.toDate,
      ru.stats.activity,
      ru.stats.queues,
    ])
  })

  it('each queue leads to the screen where it gets shorter, and nothing else is a link', () => {
    renderWithIntl(<StatsView stats={stats} />)
    expect(screen.getAllByRole('link').map((link) => [textOf(link), link.getAttribute('href')])).toEqual([
      ['Ждут проверки4', '/teacher/reviews'],
      ['Учителя ждут подтверждения1', '/teacher/school?view=teachers'],
      ['Ученики ждут подтверждения7', '/teacher/school?view=students'],
      ['Предложения учеников2', '/teacher/initiatives?seg=pending'],
      ['Открытые жалобы5', '/teacher/school?view=reports'],
    ])
    expect(screen.queryByRole('button')).toBeNull() // no download (Stage 2)
  })
})

describe('«Статистика» on /admin', () => {
  it('every school by its name: people, hours, works of both kinds, certificates and what waits', () => {
    const quiet = { ...stats, queues: { works: 0, teachers: 0, students: 0, proposals: 0, reports: 0 } }
    renderWithIntl(
      <AdminStats
        schools={[
          { id: 'binom', name: 'Школа BINOM', stats },
          { id: 'other', name: 'Другая школа', stats: quiet },
        ]}
      />,
    )
    const [first, second] = screen.getAllByTestId('admin-stats-school')
    expect([first!.dataset.id, second!.dataset.id]).toEqual(['binom', 'other'])
    expect(within(first!).getByRole('heading', { level: 3 }).textContent).toBe('Школа BINOM')
    expect(tiles(['participants', 'volunteer_hours', 'works', 'certificates'], first)).toEqual([
      'Участники312',
      'Часы волонтёрства1 874,5',
      'Работы85',
      'Грамоты402',
    ])
    expect(within(first!).getAllByRole('listitem').map(textOf)).toEqual([
      'Ждут проверки · 4',
      'Учителя ждут подтверждения · 1',
      'Ученики ждут подтверждения · 7',
      'Предложения учеников · 2',
      'Открытые жалобы · 5',
    ])
    // The admin cannot open the desk of a school
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('the strip on the portal', () => {
  it.each([
    ['ru', ru, '1 874 часа · 85 работ · 32 акции'],
    ['kk', kk, '1 874 сағат · 85 жұмыс · 32 акция'],
    ['en', en, '1,874 hours · 85 works · 32 actions'],
  ] as const)('%s: full hours, and the words fit the numbers', (locale, messages, text) => {
    render(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="Asia/Almaty">
        <PortalCounters counters={{ hours: 1874.5, works: 85, actions: 32 }} />
      </NextIntlClientProvider>,
    )
    expect(textOf(screen.getByTestId('portal-counters'))).toBe(text)
  })
})
