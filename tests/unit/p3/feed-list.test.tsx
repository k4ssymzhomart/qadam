import { fireEvent, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import { emptyFilters } from '@/features/volunteer/feed-filters'
import type { Feed, MyInitiatives } from '@/features/volunteer/queries'
import type { EventCardItem } from '@/features/volunteer/types'
import ru from '../../../messages/ru.json'
import { renderWithIntl } from '../render'
import { textOf } from './text-of'

const joinInitiative = vi.fn()
vi.mock('@/features/volunteer/actions', () => ({ joinInitiative, leaveInitiative: vi.fn(), countInitiatives: vi.fn() }))
vi.mock('@/features/onboarding/actions', () => ({ submitSchoolJoinCode: vi.fn() }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
const { FeedControls } = await import('@/features/volunteer/components/feed-controls')
const { FeedList, MineList } = await import('@/features/volunteer/components/feed-list')

const t = ru.volunteer
const item = (id: string, over: Partial<EventCardItem> = {}): EventCardItem => ({
  initiative: {
    id,
    href: `/volunteer/${id}`,
    title: `Акция ${id}`,
    category: 'ecology',
    format: 'offline',
    dateLabel: 'сб, 19 дек., 10:00',
    day: '19',
    month: 'дек.',
    timeLabel: '10:00',
    isToday: false,
    hoursLabel: '2',
    capacity: 30,
    taken: 12,
    waitlistEnabled: true,
    organiser: { kind: 'school', name: 'Школа' },
    gradeMin: null,
    gradeMax: null,
  },
  viewer: 'none',
  waitlistPosition: null,
  ...over,
})
const feed = (...items: EventCardItem[]): Feed => ({
  groups: [{ key: 'week', items }],
  shown: items.length,
  total: items.length,
})
const mine = (patch: Partial<MyInitiatives>): MyInitiatives => ({
  proposals: [],
  soon: [],
  awaiting: [],
  past: [],
  ...patch,
})
const show = (ui: ReactElement) => renderWithIntl(<ToastProvider>{ui}</ToastProvider>)
const showFeed = (...items: EventCardItem[]) =>
  show(
    <FeedControls filters={emptyFilters} total={items.length} dates={{}}>
      <FeedList feed={feed(...items)} />
    </FeedControls>,
  )

beforeEach(() => vi.clearAllMocks())

describe('the feed', () => {
  it('asks before joining an action at the time of another one, also from a card (docs/01 §7.2)', () => {
    showFeed(item('a', { overlapTitle: 'Концерт' }))
    fireEvent.click(screen.getByTestId('volunteer-join-button'))
    const sheet = within(screen.getByTestId('volunteer-overlap-sheet'))
    expect(sheet.getByText(/Концерт/)).not.toBeNull()
    expect(joinInitiative).not.toHaveBeenCalled()
  })

  it('names each group and each action of it once', () => {
    showFeed(item('a'), item('b', { viewer: 'registered' }))
    const group = within(screen.getByTestId('volunteer-group-week'))
    expect(group.getByRole('heading', { name: t.thisWeek })).not.toBeNull()
    expect(group.getAllByTestId('initiative-card').map((card) => card.dataset.id)).toEqual(['a', 'b'])
    expect(screen.queryByTestId('volunteer-more')).toBeNull()
  })
})

describe('«Мои» (P3-S6, S8)', () => {
  it('shows only the groups that have something, in the order of what comes next', () => {
    show(
      <MineList
        mine={mine({
          proposals: [{ item: item('p'), status: 'draft', returnReason: 'Мало деталей' }] as MyInitiatives['proposals'],
          soon: [item('s', { viewer: 'registered' })],
          past: [item('o', { viewer: 'closed' })],
        })}
      />,
    )
    expect(screen.getAllByRole('heading', { level: 2 }).map(textOf)).toEqual([
      t.feed.myProposals,
      t.feed.soon,
      t.feed.past,
    ])
    expect(textOf(screen.getByTestId('volunteer-group-proposals'))).toContain('Мало деталей')
    expect(screen.queryByTestId('volunteer-join-button')).toBeNull()
  })

  it('leads to the feed when there is nothing yet', () => {
    show(<MineList mine={mine({})} />)
    const empty = within(screen.getByTestId('volunteer-mine-empty'))
    expect(empty.getByRole('link', { name: t.emptyMineAction }).getAttribute('href')).toBe('/volunteer')
  })
})
