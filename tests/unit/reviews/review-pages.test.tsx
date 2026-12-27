import { screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/toast'
import type { ReviewQueue, ReviewQueueState } from '@/features/reviews/types'
import type { Viewer } from '@/lib/auth/viewer'
import ru from '../../../messages/ru.json'
import { textOf } from '../p3/text-of'
import { renderWithIntl } from '../render'
import { NEXT, reviewWorkOf, WORK } from './review-work'

// /teacher/reviews and /teacher/reviews/[workId] (P5 §6.2.2, §6.2.3): who gets in, what is asked of the database and what
// the client gets. The controls and the screen have tests of their own.
vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: never) => createTranslator({ locale: 'ru', messages: ru, namespace }),
  getLocale: async () => 'ru',
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<object>()),
  usePathname: () => '/teacher/reviews',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  notFound: () => {
    throw new Error('not found')
  },
}))
let viewer: Viewer
let gate: string | null
vi.mock('@/lib/auth/viewer', () => ({ requireOnboarded: async () => viewer, staffGate: () => gate }))
const getReviewQueue = vi.fn<(viewer: Viewer, state: ReviewQueueState, locale: string) => Promise<ReviewQueue>>()
const getReviewWork = vi.fn()
vi.mock('@/features/reviews/queries', () => ({ getReviewQueue, getReviewWork }))
vi.mock('@/components/shell/no-access-screen', () => ({
  NoAccess: ({ reason }: { reason: string }) => <p data-testid="no-access">{reason}</p>,
}))
vi.mock('@/components/shell/focused-page', () => ({
  FocusedPage: ({ children }: { children: React.ReactNode }) => children,
}))
const screenProps = vi.fn<(props: Record<string, unknown>) => void>()
vi.mock('@/features/reviews/components/review-screen', () => ({
  ReviewScreen: (props: Record<string, unknown>) => {
    screenProps(props)
    return <p data-testid="review" />
  },
}))
const queue = await import('@/app/(app)/(teacher)/teacher/reviews/page')
const review = await import('@/app/(app)/(teacher)/teacher/reviews/[workId]/page')
const { default: ReviewNotFound } = await import('@/app/(app)/(teacher)/teacher/reviews/[workId]/not-found')

const EMPTY: ReviewQueue = { rows: [], counts: { waiting: 0, mine: 0, done: 0 }, subjects: [], grades: [] }
const show = async (page: Promise<React.ReactElement>) => renderWithIntl(<ToastProvider>{await page}</ToastProvider>)
const openQueue = (searchParams: Record<string, string> = {}) =>
  show(queue.default({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }))
const openWork = (workId: string) =>
  show(review.default({ params: Promise.resolve({ workId }), searchParams: Promise.resolve({}) }))

beforeEach(() => {
  vi.clearAllMocks()
  viewer = { id: 'me', role: 'teacher', schoolId: 'binom', isStaff: true, isSchoolAdmin: false } as Viewer
  gate = null
  getReviewQueue.mockResolvedValue(EMPTY)
  getReviewWork.mockResolvedValue(reviewWorkOf())
})

describe('whoever is not confirmed', () => {
  it('reads why on both pages, and no work is asked for', async () => {
    gate = 'teacherPending'
    await openQueue()
    await openWork(WORK)
    expect(screen.getAllByTestId('no-access').map(textOf)).toEqual(['teacherPending', 'teacherPending'])
    expect(getReviewQueue).not.toHaveBeenCalled()
    expect(getReviewWork).not.toHaveBeenCalled()
  })
})

describe('/teacher/reviews', () => {
  it('asks for what the address says, and reads anything else as «not chosen»', async () => {
    await openQueue({ seg: 'done', type: 'research', grade: '42', round: '2' })
    expect(getReviewQueue).toHaveBeenCalledExactlyOnceWith(
      viewer,
      { seg: 'done', type: 'research', subject: null, grade: null, round: 2 },
      'ru',
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(ru.teacher.review.title)
  })
})

describe('/teacher/reviews/[workId]', () => {
  it('hands over the work and the whole queue, with no more about the others than the pane shows', async () => {
    getReviewQueue.mockResolvedValue({
      ...EMPTY,
      rows: [
        {
          key: NEXT,
          id: NEXT,
          title: 'Другая',
          type: 'project',
          subject: 'physics',
          subjectLabel: 'Физика',
          who: 'Нур Асель · 8 класс',
          authorGrade: 8,
          round: 2,
          status: 'submitted',
          decision: null,
          when: 'ждёт 2 дня',
        },
      ],
    })
    await openWork(WORK.toUpperCase()) // as some mail programs write a link
    expect(getReviewWork).toHaveBeenCalledExactlyOnceWith(viewer, WORK, 'ru')
    expect(getReviewQueue.mock.calls[0]![1]).toEqual({
      seg: 'waiting',
      type: null,
      subject: null,
      grade: null,
      round: null,
    })
    expect(screenProps.mock.lastCall![0]).toEqual({
      work: reviewWorkOf(),
      queue: [{ id: NEXT, title: 'Другая', who: 'Нур Асель · 8 класс', when: 'ждёт 2 дня', round: 2 }],
      viewerId: 'me',
      canModerate: false,
    })
  })

  it('only the school_admin may show a hidden work again', async () => {
    viewer = { ...viewer, isSchoolAdmin: true } as Viewer
    await openWork(WORK)
    expect(screenProps.mock.lastCall![0]).toMatchObject({ canModerate: true })
  })

  it('taken back, of another school or none at all: one and the same page, with the way to the queue', async () => {
    getReviewWork.mockResolvedValue(null)
    await expect(openWork('abc')).rejects.toThrow('not found')
    await show(ReviewNotFound())
    const page = screen.getByTestId('status-screen')
    expect(textOf(page)).toContain(ru.errors.workUnavailable)
    expect(screen.getByRole('link', { name: ru.teacher.review.toQueue }).getAttribute('href')).toBe('/teacher/reviews')
  })

  it('no name and no title of a work in the title of the tab', async () => {
    for (const page of [queue, review]) {
      const { title } = await page.generateMetadata()
      expect(title).toMatch(new RegExp(`^${ru.teacher.review.title} · `))
    }
  })
})
