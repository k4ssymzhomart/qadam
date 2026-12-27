// Small additions to the kit that /home, /me and the shell brought along in P3.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ActivityStrip } from '@/components/ui/activity-strip'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { SettingsSection } from '@/components/ui/settings-section'
import { SummaryCard } from '@/components/ui/summary-card'
import { EventCard } from '@/components/volunteer/event-card'
import { celebrateFirstJoin, FirstJoinCelebration } from '@/features/volunteer/components/first-join'
import ru from '../../../messages/ru.json'
import { inIntl, renderWithIntl } from '../render'
import { textOf } from './text-of'

const router = { back: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/notifications' }))
vi.mock('@/features/profile/actions', () => ({ setLocale: vi.fn() }))

const { AppHeader } = await import('@/components/shell/app-header')
const { PicturePage } = await import('@/components/shell/picture-page')
const { restoreFocus, whatWasPressed } = await import('@/lib/restore-focus')

beforeEach(() => vi.clearAllMocks())

describe('AppHeader back', () => {
  const press = () => fireEvent.click(screen.getByRole('button', { name: ru.ui.back }))
  const historyOf = (length: number) => vi.spyOn(window.history, 'length', 'get').mockReturnValue(length)

  it('goes back in history, or home when the visit began on this page (a link from Telegram)', () => {
    renderWithIntl(<AppHeader variant="pushed" title="Уведомления" homeHref="/teacher" />)
    const length = historyOf(2)
    press()
    expect(router.back).toHaveBeenCalledTimes(1)
    length.mockReturnValue(1)
    press()
    expect(router.back).toHaveBeenCalledTimes(1)
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/teacher')
    length.mockRestore()
  })
})

describe('AppHeader with the title in the bar', () => {
  const inBar = () => within(screen.getByTestId('app-header')).getByText('Проверка')

  it('is read out where the page has another h1; beside its own h1 it only repeats that and stays silent', () => {
    const { rerender } = renderWithIntl(<AppHeader variant="pushed" title="Проверка" hideTitle titleInBar />)
    expect(inBar().getAttribute('aria-hidden')).toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
    rerender(inIntl(<AppHeader variant="pushed" title="Проверка" />))
    expect(inBar().getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Проверка')
  })
})

describe('SummaryCard, SettingsSection, ActivityStrip, PicturePage', () => {
  const stats = [1, 2, 3].map((value) => ({ label: `n${value}`, value })) as never

  it('a note stands in the place of the bar', () => {
    renderWithIntl(<SummaryCard value={0} unit="ч" label="волонтёрства" note="Первая акция" stats={stats} />)
    expect(screen.getByText('Первая акция')).toBeDefined()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('a section can link to all of its rows; the link is described by the title', () => {
    renderWithIntl(
      <SettingsSection title="Часы" action={{ href: '/me?hours=all#hours' }}>
        <p>row</p>
      </SettingsSection>,
    )
    const link = screen.getByRole('link', { name: ru.ui.all })
    expect(link.getAttribute('href')).toBe('/me?hours=all#hours')
    expect(document.getElementById(link.getAttribute('aria-describedby')!)?.textContent).toBe('Часы')
  })

  it('«Все» can open a sheet instead: a button with the same words and context (P5-S1)', () => {
    const open = vi.fn()
    renderWithIntl(
      <SettingsSection title="Ученики" action={{ onClick: open }}>
        <p>row</p>
      </SettingsSection>,
    )
    expect(screen.queryByRole('link')).toBeNull()
    const button = screen.getByRole('button', { name: ru.ui.all })
    expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('Ученики')
    fireEvent.click(button)
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('the pegs may shrink, so seven of them fit at 200 % text', () => {
    const days = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${21 + i}`,
      label: `день ${i}`,
      weekday: 'пн',
      state: 'none' as const,
    }))
    renderWithIntl(<ActivityStrip days={days} title="На этой неделе: 0" />)
    const pegs = screen.getAllByRole('listitem')
    expect(pegs).toHaveLength(7)
    expect(pegs.every((peg) => peg.classList.contains('min-w-0'))).toBe(true)
  })

  it('an empty screen is never wider than the page, whatever its longest word', () => {
    renderWithIntl(<EmptyState art="rosette" title="Мадақтамалар осында шығады." body="Мұғалім растағанда." />)
    const heading = screen.getByRole('heading')
    for (const element of [heading, screen.getByText('Мұғалім растағанда.'), heading.parentElement!])
      expect(element.classList.contains('w-full')).toBe(true)
  })

  it('a loading picture page shows no object that would change a moment later', () => {
    const { container } = renderWithIntl(
      <PicturePage art="compass" title="Главная" loading>
        <p>…</p>
      </PicturePage>,
    )
    expect(container.innerHTML).not.toContain('compass')
    expect(screen.getByTestId('hero-loading')).toBeDefined()
  })
})

describe('restoreFocus', () => {
  const page = (button: boolean) => (
    <main>
      <h1>Главная</h1>
      <section>
        <h2>Для тебя</h2>
        {button && <button type="button">Записаться</button>}
      </section>
      <FirstJoinCelebration />
    </main>
  )

  it('gives the focus of a control that has gone to the heading of its section, and no other', () => {
    const { rerender } = renderWithIntl(page(true))
    screen.getByRole('button').focus()
    const pressed = whatWasPressed()
    restoreFocus(pressed)
    expect(textOf(document.activeElement)).toBe('Записаться')
    rerender(inIntl(page(false)))
    restoreFocus(pressed)
    expect(textOf(document.activeElement)).toBe('Для тебя')
    ;(document.activeElement as HTMLElement).blur()
    restoreFocus(null)
    expect(document.activeElement).toBe(document.body)
  })

  it('in an open sheet the focus stays in it: its title takes it', () => {
    const sheet = (row: boolean) => (
      <section>
        <h2>Координаторы</h2>
        <dialog open aria-label="Добавить">
          <h2>Добавить координатора</h2>
          {row && <button type="button">Выдать статус</button>}
        </dialog>
      </section>
    )
    const { rerender } = renderWithIntl(sheet(true))
    screen.getByRole('button').focus()
    const pressed = whatWasPressed()
    rerender(inIntl(sheet(false)))
    restoreFocus(pressed)
    expect(textOf(document.activeElement)).toBe('Добавить координатора')
  })

  it('a decision that takes away the button which has opened its sheet', async () => {
    const decide = (open: boolean, button: boolean) => (
      <section>
        <h2>Статус</h2>
        {button && <button type="button">Остановить</button>}
        <Dialog open={open} onClose={() => {}} title="Остановить кампанию?">
          <button type="button">Да</button>
        </Dialog>
      </section>
    )
    const { rerender } = renderWithIntl(decide(false, true))
    screen.getByRole('button', { name: 'Остановить' }).focus()
    rerender(inIntl(decide(true, true)))
    screen.getByRole('button', { name: 'Да' }).focus()
    rerender(inIntl(decide(false, false)))
    await waitFor(() => expect(textOf(document.activeElement)).toBe('Статус'))
  })

  it('after the moment of a first join: its button has left Home meanwhile', async () => {
    localStorage.clear()
    const after = vi.fn()
    const { rerender } = renderWithIntl(page(true))
    screen.getByRole('button').focus()
    act(() => void celebrateFirstJoin(after))
    const moment = await screen.findByRole('dialog', { name: ru.volunteer.celebrate.firstJoinTitle })
    rerender(inIntl(page(false)))
    expect(moment.isConnected).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: ru.volunteer.celebrate.firstJoinAction }))
    expect(after).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(textOf(document.activeElement)).toBe('Для тебя'))
  })
})

describe('EventCard on a white desktop page', () => {
  it('turns white from 1200 px only where nothing says that the page is white (/home)', () => {
    renderWithIntl(
      <EventCard
        viewer="closed"
        initiative={{
          id: 'i',
          href: '/volunteer/i',
          title: 'Субботник',
          category: 'ecology',
          format: 'offline',
          dateLabel: 'сб, 19 дек., 10:00',
          day: '19',
          month: 'дек.',
          timeLabel: '10:00',
          isToday: false,
          hoursLabel: '2',
          capacity: null,
          taken: 0,
          waitlistEnabled: true,
          organiser: { kind: 'person', name: 'Гульнара С.' },
          gradeMin: null,
          gradeMax: null,
        }}
      />,
    )
    const names = [...screen.getByTestId('initiative-card').classList].filter((name) => name.startsWith('lg:'))
    expect(names.length).toBeGreaterThan(0)
    expect(names.every((name) => name.startsWith('lg:not-in-data-[surface=white]:'))).toBe(true)
  })
})
