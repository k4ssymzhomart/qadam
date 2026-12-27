// For the tests of /teacher/reviews/[workId]: a work as `getReviewWork` hands it over.
import type { ReviewWork } from '@/features/reviews/types'

export const WORK = '50000000-0000-4000-a000-000000000001'
export const NEXT = '50000000-0000-4000-a000-000000000002'
export const VERSION = '2026-12-24T07:00:00.123456+00:00'

/** Sent once, by one student, and it waits */
export const reviewWorkOf = (change: Partial<ReviewWork> = {}): ReviewWork => ({
  id: WORK,
  type: 'project',
  title: 'Умная кормушка',
  description: 'Кормушка считает птиц.',
  subject: 'Физика',
  tags: [],
  links: [],
  files: [],
  status: 'submitted',
  round: 1,
  author: { name: 'Жанов Ербол', grade: '10 класс' },
  team: null,
  submittedOn: '24 дек.',
  version: VERSION,
  askedReviewer: null,
  history: [],
  timeline: [],
  lastMark: null,
  defendedOn: null,
  hidden: null,
  nextId: NEXT,
  ...change,
})
