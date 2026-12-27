import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReviewQueueState } from '@/features/reviews/types'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { refused, restDb, type Call, type Reply } from './rest-db'

// What the teacher cabinet reads (P5 §6.2.1 to §6.2.3): which questions go to the database, how often, and what the rows say.
// Who may see which row is the matter of RLS (pgTAP).
const db = restDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: 'teacher' }) =>
    createTranslator({ locale, namespace, messages: { ru, kk, en }[locale] as typeof ru }),
}))
const { getInboxDot, getReviewQueue, getReviewWork, getTeacherInbox } = await import('@/features/reviews/queries')

const id = (n: number) => `50000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const who = (change: object = {}) =>
  ({
    id: id(900),
    role: 'teacher',
    schoolId: 'binom',
    isStaff: true,
    isSchoolAdmin: false,
    ...change,
  }) as Viewer
const teacher = who()
const deputy = who({ id: id(901), role: 'school_admin', isSchoolAdmin: true })
/** Nobody of these has an inbox. */
const others = [
  who({ isStaff: false }), // waits for the school's confirmation
  who({ role: 'student', isStaff: false }),
  who({ role: 'admin', schoolId: null, isStaff: false }),
]
/** 20 December 2026, 14:00 in Almaty */
const now = new Date('2026-12-20T09:00:00Z')

const person = (full_name: string | null, grade: number | null = 10, display_name = 'Star-9') => ({
  display_name,
  grade,
  profile_private: { full_name },
})
const work = (n: number, change: object = {}) => ({
  id: id(n),
  title: `Работа ${n}`,
  type: 'project',
  subject: 'physics',
  status: 'submitted',
  submitted_at: `2026-12-${String(18 - n).padStart(2, '0')}T06:00:00.123456+00:00`,
  reviewed_at: null,
  revision_count: 0,
  author: person('Жанов Ербол'),
  teams: null,
  ...change,
})
const action = (n: number, change: object = {}) => ({
  id: id(100 + n),
  title: `Акция ${n}`,
  starts_at: '2026-12-15T04:00:00+00:00',
  ends_at: '2026-12-15T06:00:00+00:00',
  location: 'Парк',
  created_by: teacher.id,
  approved_by: null,
  ...change,
})

/** `initiatives` is asked for four things. */
const actions =
  (answers: { ended?: Reply; pending?: Reply; today?: Reply; own?: Reply }) =>
  ({ query }: Call): Reply | undefined => {
    if (query.created_by) return answers.own ?? { count: 1 }
    if (query.status === 'eq.pending_approval') return answers.pending
    return query.ends_at ? answers.ended : answers.today
  }
const stats = { participants: 96, projects: 31, research: 9, volunteer_hours: 412.5 }

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.calls.length = 0
})

describe('getTeacherInbox', () => {
  const section = async (key: string, viewer = teacher, locale: Locale = 'ru') =>
    (await getTeacherInbox(viewer, locale, now)).sections.find((one) => one.key === key)

  it.each(others)('asks nothing for somebody without a confirmed place in the staff', async (viewer) => {
    expect(await getTeacherInbox(viewer, 'ru', now)).toMatchObject({
      sections: [],
      primary: { kind: 'create', href: '/teacher/initiatives/new' },
    })
    expect(db.calls).toEqual([])
  })

  it('asks for everything at once', async () => {
    const answer = db.hold()
    const inbox = getTeacherInbox(deputy, 'ru', now)
    await new Promise((done) => setTimeout(done, 5))
    expect(db.calls.map(({ to }) => to).sort()).toEqual([
      'initiative_signups',
      'initiatives',
      'initiatives',
      'initiatives',
      'initiatives',
      'profile_private',
      'profile_private',
      'reports',
      'rpc/stats',
      'works',
    ])
    answer()
    await inbox
    expect(db.calls).toHaveLength(10)
  })

  it('works that wait: whose, since when, which round, and how many there are beyond the three', async () => {
    db.answers({
      works: {
        count: 12,
        rows: [
          work(1, { revision_count: 2 }),
          work(2, {
            submitted_at: '2026-12-20T03:00:00+00:00',
            teams: { name: 'Smart Astana', team_members: [{}, {}, {}] },
          }),
          work(3, { author: person(null, 9, 'Алия М.'), submitted_at: '2026-12-19T06:00:00+00:00' }),
        ],
      },
    })
    expect(await section('reviews')).toEqual({
      key: 'reviews',
      count: 12,
      longest: 'Дольше всех ждёт: 3 дня',
      allHref: '/teacher/reviews',
      rows: [
        {
          id: id(1),
          title: 'Работа 1',
          meta: 'Жанов Ербол · 10 класс · ждёт 3 дня',
          href: `/teacher/reviews/${id(1)}`,
          round: 3,
        },
        // Its title may be only that of the hackathon (G4)
        {
          id: id(2),
          title: 'Работа 2',
          meta: 'Smart Astana · 3 ученика · ждёт с сегодняшнего дня',
          href: `/teacher/reviews/${id(2)}`,
          round: null,
        },
        {
          id: id(3),
          title: 'Работа 3',
          meta: 'Алия М. · 9 класс · ждёт 1 день',
          href: `/teacher/reviews/${id(3)}`,
          round: null,
        },
      ],
    })
    expect(db.to('works')[0]!.query).toMatchObject({
      school_id: 'eq.binom',
      status: 'eq.submitted',
      order: 'submitted_at.asc,id.asc',
    })
  })

  it('an author nobody can read has a neutral word instead of a hole', async () => {
    db.answers({ works: { rows: [work(1, { author: null })] } })
    expect((await section('reviews'))!.rows[0]!.meta).toBe('Ученик · ждёт 3 дня')
    expect((await section('reviews', teacher, 'kk'))!.rows[0]!.meta).toMatch(/^Оқушы · /)
  })

  it('lists to confirm: ended, mine, with somebody marked and not confirmed', async () => {
    db.answers({
      initiatives: actions({
        ended: {
          rows: [
            action(1),
            action(2, { created_by: id(902), approved_by: teacher.id }),
            action(3), // nobody was there
            action(4, { created_by: id(902) }), // of a colleague
          ],
        },
      }),
      initiative_signups: {
        rows: [action(1), action(2), action(1), action(4)].map((one) => ({ initiative_id: one.id })),
      },
    })
    expect(await section('confirm')).toEqual({
      key: 'confirm',
      count: 2,
      longest: 'Дольше всех ждёт: 5 дней',
      allHref: '/teacher/initiatives',
      rows: [
        {
          id: id(101),
          title: 'Акция 1',
          meta: '15 дек. · 2 отмечены · грамоты ещё не выданы',
          href: `/teacher/initiatives/${id(101)}`,
          round: null,
        },
        {
          id: id(102),
          title: 'Акция 2',
          meta: '15 дек. · 1 отмечен · грамоты ещё не выданы',
          href: `/teacher/initiatives/${id(102)}`,
          round: null,
        },
      ],
    })
    // The deputy head confirms for the whole school
    expect((await section('confirm', deputy))!.count).toBe(3)
    // Hours and disputes are closed columns, and nothing here needs a person
    expect(db.to('initiative_signups')[0]!.query).toMatchObject({
      select: 'initiative_id,initiatives!inner(id)',
      status: 'eq.attended',
      confirmed_at: 'is.null',
      'initiatives.school_id': 'eq.binom',
      'initiatives.status': 'eq.published',
      'initiatives.ends_at': `lte.${now.toISOString()}`,
    })
  })

  it('counts marks beyond the thousand that one answer holds', async () => {
    db.answers({
      initiatives: actions({ ended: { rows: [action(1)] } }),
      initiative_signups: ({ query }) => ({
        rows: Array.from({ length: query.offset === '0' ? 1000 : 7 }, () => ({ initiative_id: id(101) })),
      }),
    })
    expect((await section('confirm'))!.rows[0]!.meta).toMatch(/· 1\s007 отмечены ·/)
    expect(db.to('initiative_signups').map(({ query }) => [query.offset, query.limit, query.order])).toEqual([
      ['0', '1000', 'id.asc'],
      ['1000', '1000', 'id.asc'],
    ])
  })

  it('proposals say whom the student has asked', async () => {
    const sent = (n: number, preferred_curator_id: string | null, curator: string | null) => ({
      id: id(100 + n),
      title: `Идея ${n}`,
      preferred_curator_id,
      updated_at: '2026-12-18T05:00:00+00:00',
      proposer: { display_name: 'Дана О.', grade: 11 },
      curator: curator && { display_name: curator },
    })
    db.answers({
      initiatives: actions({
        pending: {
          count: 5,
          rows: [sent(1, null, null), sent(2, teacher.id, 'Гульнара Сериковна'), sent(3, id(902), 'Нурлан Ахметович')],
        },
      }),
    })
    const proposals = await section('proposals')
    expect(proposals).toMatchObject({
      count: 5,
      longest: 'Дольше всех ждёт: 2 дня',
      allHref: '/teacher/initiatives?seg=pending',
    })
    expect(proposals!.rows.map(({ meta }) => meta)).toEqual([
      'Дана О. · 11 класс · ждёт куратора',
      'Дана О. · 11 класс · просит вас стать куратором',
      'Дана О. · 11 класс · хочет куратора: Нурлан Ахметович',
    ])
  })

  it('today is the day in Almaty, and only the actions that this teacher curates', async () => {
    const today = { starts_at: '2026-12-20T10:00:00+00:00', ends_at: '2026-12-20T12:30:00+00:00' }
    db.answers({
      initiatives: actions({
        today: {
          rows: [
            action(1, { ...today, capacity: 10, registered_count: 3 }),
            action(2, { ...today, created_by: id(902) }),
            action(3, { ...today, location: null, capacity: null, registered_count: 4 }),
          ],
        },
      }),
    })
    expect(await section('today')).toMatchObject({
      count: 2,
      longest: null,
      allHref: null,
      rows: [{ meta: '15:00–17:30 · Парк' }, { meta: '15:00–17:30' }],
    })
    // Places only where there is a limit
    expect((await section('today'))!.rows.map(({ places }) => places)).toEqual([{ taken: 3, capacity: 10 }, undefined])
    expect(db.to('initiatives').find(({ query }) => query.starts_at)!.query).toMatchObject({
      school_id: 'eq.binom',
      status: 'eq.published',
      starts_at: 'gte.2026-12-19T19:00:00.000Z lt.2026-12-20T19:00:00.000Z',
    })
  })

  const student = (n: number) => ({
    user_id: id(200 + n),
    full_name: `Нуров ${n}`,
    profiles: { display_name: `Н. ${n}`, grade: 7, created_at: '2026-12-16T05:00:00+00:00' },
  })
  it('waiting students open in a sheet of the teacher and on a page of the deputy head', async () => {
    db.answers({ profile_private: { count: 60, rows: Array.from({ length: 50 }, (_, n) => student(n)) } })
    const inbox = await getTeacherInbox(teacher, 'ru', now)
    expect(inbox.sections).toEqual([
      expect.objectContaining({ key: 'students', count: 60, longest: 'Дольше всех ждёт: 4 дня', allHref: null }),
    ])
    expect(inbox.sections[0]!.rows).toHaveLength(3)
    expect(inbox.students).toHaveLength(50)
    expect(inbox.students[0]).toEqual({
      id: id(200),
      title: 'Нуров 0',
      meta: '7 класс · ждёт 4 дня',
      href: null,
      round: null,
    })
    expect(db.to('profile_private')).toHaveLength(1)
    expect(db.to('profile_private')[0]!.query).toMatchObject({
      'profiles.school_id': 'eq.binom',
      'profiles.role': 'eq.student',
      'profiles.onboarded_at': 'not.is.null',
      'profiles.school_verified_at': 'is.null',
      membership_declined_at: 'is.null',
      limit: '50',
    })
    expect((await section('students', deputy))!.allHref).toBe('/teacher/school?view=students')
  })

  it('new teachers and reports are for the deputy head alone', async () => {
    const newcomer = (n: number, changed: string | null) => ({
      user_id: id(300 + n),
      full_name: n ? null : 'Ахметов Нурлан',
      school_admin_requested_at: n ? null : '2026-12-19T05:00:00+00:00',
      profiles: {
        display_name: 'Нурлан А.',
        staff_title: 'Учитель информатики',
        teacher_status_changed_at: changed,
        created_at: '2026-12-10T05:00:00+00:00',
      },
    })
    db.answers({
      profile_private: ({ query }) =>
        query['profiles.role'] === 'eq.teacher'
          ? { rows: [newcomer(0, '2026-12-19T05:00:00+00:00'), newcomer(1, null)] }
          : undefined,
      reports: {
        rows: [
          {
            target_type: 'work',
            target_id: id(1),
            reason: 'spam',
            details: null,
            created_at: '2026-12-17T05:00:00+00:00',
          },
          {
            target_type: 'work',
            target_id: id(1),
            reason: 'spam',
            details: null,
            created_at: '2026-12-18T05:00:00+00:00',
          },
          {
            target_type: 'team',
            target_id: id(2),
            reason: 'other',
            details: null,
            created_at: '2026-12-19T05:00:00+00:00',
          },
        ],
      },
      works: ({ query }) =>
        query.id ? { rows: [{ id: id(1), title: 'Умная теплица', public_hold: true }] } : undefined,
    })
    const { sections } = await getTeacherInbox(deputy, 'ru', now)
    expect(sections).toMatchObject([
      {
        key: 'teachers',
        count: 2,
        longest: 'Дольше всех ждёт: 10 дней',
        allHref: '/teacher/school?view=teachers',
        rows: [
          { title: 'Нурлан А.', meta: 'Учитель информатики · ждёт 10 дней', href: '/teacher/school?view=teachers' },
          { title: 'Ахметов Нурлан', meta: 'Учитель информатики · Просит права завуча · ждёт 1 день' },
        ],
      },
      {
        key: 'reports',
        count: 2,
        longest: 'Дольше всех ждёт: 3 дня',
        allHref: '/teacher/school?view=reports',
        rows: [
          { title: 'Умная теплица', meta: 'Работа · 2 жалобы', href: '/teacher/school?view=reports' },
          { title: 'Материал удалён', meta: 'Команда · 1 жалоба' },
        ],
      },
    ])
    db.calls.length = 0
    expect((await getTeacherInbox(teacher, 'ru', now)).sections).toEqual([])
    expect(db.to('reports')).toEqual([])
    expect(db.to('profile_private')).toHaveLength(1)
  })

  it('the one ink action: the oldest work, else the oldest list, else a new action', async () => {
    const list = {
      initiatives: actions({ ended: { rows: [action(1)] } }),
      initiative_signups: { rows: [{ initiative_id: id(101) }] },
    }
    const primary = async (answers: Parameters<typeof db.answers>[0]) => {
      db.answers(answers)
      return (await getTeacherInbox(teacher, 'ru', now)).primary
    }
    expect(await primary({ ...list, works: { rows: [work(1), work(2)] } })).toEqual({
      kind: 'review',
      href: `/teacher/reviews/${id(1)}`,
    })
    expect(await primary(list)).toEqual({ kind: 'confirm', href: `/teacher/initiatives/${id(101)}` })
    expect(await primary({})).toEqual({ kind: 'create', href: '/teacher/initiatives/new' })
  })

  it('the numbers of the school come along, and the inbox does without them', async () => {
    db.answers({ 'rpc/stats': { rows: stats }, initiatives: actions({ own: { count: 0 } }) })
    expect(await getTeacherInbox(teacher, 'ru', now)).toMatchObject({
      stats: { participants: 96, works: 40, hours: 412.5 },
      firstRun: true,
    })
    db.answers({ 'rpc/stats': refused('boom', 'XX000'), initiatives: actions({}) })
    expect(await getTeacherInbox(teacher, 'ru', now)).toMatchObject({ stats: null, firstRun: false })
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'inbox', error: 'stats: XX000' }]])
  })

  it('a list that did not come is an error and not an empty inbox', async () => {
    db.answers({ works: refused('boom', 'XX000') })
    await expect(getTeacherInbox(teacher, 'ru', now)).rejects.toThrow('inbox.works: XX000')
  })
})

describe('getInboxDot', () => {
  const some = (to: string, fits: (query: Record<string, string>) => boolean = () => true) =>
    db.reply.mockImplementation((call) => ({ count: call.to === to && fits(call.query) ? 2 : 0 }))

  it('only counts, and only for the staff', async () => {
    some('nothing')
    for (const viewer of others) expect(await getInboxDot(viewer, now)).toBe(false)
    expect(db.calls).toEqual([])
    expect(await getInboxDot(teacher, now)).toBe(false)
    expect(db.calls.map(({ method, to }) => `${method} ${to}`).sort()).toEqual([
      'HEAD initiatives',
      'HEAD initiatives',
      'HEAD initiatives',
      'HEAD profile_private',
      'HEAD works',
    ])
    db.calls.length = 0
    expect(await getInboxDot(deputy, now)).toBe(false)
    expect(db.calls.map(({ to }) => to).sort()).toEqual([
      'initiatives',
      'initiatives',
      'initiatives',
      'profile_private',
      'profile_private',
      'reports',
      'works',
    ])
  })

  it.each([
    ['a work', 'works', { status: 'eq.submitted' }],
    ['a proposal', 'initiatives', { status: 'eq.pending_approval' }],
    [
      'a list with somebody to confirm',
      'initiatives',
      {
        ends_at: `lte.${now.toISOString()}`,
        'initiative_signups.status': 'eq.attended',
        'initiative_signups.confirmed_at': 'is.null',
      },
    ],
    [
      'an action today',
      'initiatives',
      {
        starts_at: 'gte.2026-12-19T19:00:00.000Z lt.2026-12-20T19:00:00.000Z',
        or: `(created_by.eq.${teacher.id},approved_by.eq.${teacher.id})`,
      },
    ],
    ['a student', 'profile_private', { 'profiles.role': 'eq.student', membership_declined_at: 'is.null' }],
  ])('%s is enough', async (_name, table, filters) => {
    some(table, (query) => Object.entries(filters).every(([column, value]) => query[column] === value))
    expect(await getInboxDot(teacher, now)).toBe(true)
  })

  it('a count that fails is worth no page', async () => {
    db.reply.mockImplementation(({ to }) => (to === 'works' ? refused('boom', 'XX000') : { count: 0 }))
    expect(await getInboxDot(teacher, now)).toBe(false)
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'inbox.dot', status: 400 }]])
    db.reply.mockImplementation(({ to }) => (to === 'works' ? refused('boom', 'XX000') : { count: 1 }))
    expect(await getInboxDot(teacher, now)).toBe(true)
  })

  it('does not wait for a database that says nothing', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
    expect(await getInboxDot(teacher, now)).toBe(false)
    expect(AbortSignal.timeout).toHaveBeenCalledWith(1500)
  })
})

describe('getReviewQueue', () => {
  const state = (change: Partial<ReviewQueueState> = {}): ReviewQueueState => ({
    seg: 'waiting',
    type: null,
    subject: null,
    grade: null,
    round: null,
    ...change,
  })
  /** The rows of the works, and how many there are of each */
  const works = (rows: object[], counts = { waiting: 0, mine: 0 }) => ({
    works: ({ method, query }: Call): Reply => {
      if (method === 'HEAD') return { count: query.reviewer_id ? counts.mine : counts.waiting }
      return { rows }
    },
  })
  const decision = (n: number, change: object = {}) => ({
    id: `r-${n}`,
    decision: 'reviewed',
    created_at: `2026-12-${String(19 - n).padStart(2, '0')}T06:00:00+00:00`,
    works: { ...work(n, { status: 'reviewed' }), work_reviews: [] },
    ...change,
  })

  it.each(others)('is empty for everybody else', async (viewer) => {
    expect(await getReviewQueue(viewer, state(), 'ru', now)).toEqual({
      rows: [],
      counts: { waiting: 0, mine: 0, done: 0 },
      subjects: [],
      grades: [],
    })
    expect(db.calls).toEqual([])
  })

  it('«Ждут»: the works of the school, the oldest first', async () => {
    db.answers({
      ...works(
        [
          work(3, { revision_count: 1 }),
          work(1, { type: 'research', subject: ' астрофизика ', author: person('Омарова Дана', 11) }),
          work(2, { subject: null, teams: { name: 'Smart Astana', team_members: [{}, {}] } }),
        ],
        { waiting: 3, mine: 1 },
      ),
      work_reviews: { count: 4 },
    })
    const queue = await getReviewQueue(teacher, state(), 'ru', now)
    expect(queue).toEqual({
      rows: [
        {
          key: id(3),
          id: id(3),
          title: 'Работа 3',
          type: 'project',
          subject: 'physics',
          subjectLabel: 'Физика',
          who: 'Жанов Ербол · 10 класс',
          authorGrade: 10,
          round: 2,
          status: 'submitted',
          decision: null,
          when: 'ждёт 5 дней',
        },
        expect.objectContaining({
          type: 'research',
          subject: 'астрофизика',
          subjectLabel: 'Астрофизика',
          who: 'Омарова Дана · 11 класс',
        }),
        expect.objectContaining({
          subject: null,
          subjectLabel: null,
          who: 'Smart Astana · 2 ученика',
          authorGrade: 10,
        }),
      ],
      counts: { waiting: 3, mine: 1, done: 4 },
      subjects: [
        { value: 'астрофизика', label: 'Астрофизика' },
        { value: 'physics', label: 'Физика' },
      ],
      grades: [10, 11],
    })
    expect(db.to('works').find(({ method }) => method === 'GET')!.query).toMatchObject({
      school_id: 'eq.binom',
      status: 'eq.submitted',
      order: 'submitted_at.asc,id.asc',
    })
  })

  it('filters narrow the rows and not what can be chosen', async () => {
    db.answers(works([work(1), work(2, { subject: 'chemistry', revision_count: 3 })], { waiting: 2, mine: 0 }))
    const queue = await getReviewQueue(teacher, state({ subject: 'chemistry', round: 3 }), 'ru', now)
    expect(queue.rows.map((row) => row.id)).toEqual([id(2)])
    expect(queue.subjects).toHaveLength(2)
    expect(queue.counts.waiting).toBe(2)
  })

  it('«Мои»: what waits first, then the newest decision', async () => {
    db.answers(
      works([
        work(4, { status: 'reviewed', reviewed_at: '2026-12-10T05:00:00+00:00' }),
        work(1),
        work(5, { status: 'needs_revision', reviewed_at: '2026-12-12T05:00:00+00:00' }),
        work(3),
      ]),
    )
    const { rows } = await getReviewQueue(teacher, state({ seg: 'mine' }), 'ru', now)
    expect(rows.map((row) => [row.id, row.status, row.when])).toEqual([
      [id(3), 'submitted', 'ждёт 5 дней'],
      [id(1), 'submitted', 'ждёт 3 дня'],
      [id(5), 'needs_revision', '12 дек.'],
      [id(4), 'reviewed', '10 дек.'],
    ])
    expect(db.to('works').find(({ method }) => method === 'GET')!.query).toMatchObject({
      reviewer_id: `eq.${teacher.id}`,
      status: 'neq.draft',
    })
  })

  it('«Готово»: one row for every decision, each with its own round', async () => {
    const both = [
      { decision: 'needs_revision', created_at: '2026-12-14T06:00:00+00:00' },
      { decision: 'reviewed', created_at: '2026-12-18T06:00:00+00:00' },
    ]
    const again = { ...work(1, { status: 'reviewed', revision_count: 1 }), work_reviews: both }
    db.answers({
      ...works([]),
      work_reviews: {
        count: 2,
        rows: [
          decision(1, { works: again }),
          decision(5, { decision: 'needs_revision', created_at: both[0]!.created_at, works: again }),
        ],
      },
    })
    const { rows, counts } = await getReviewQueue(teacher, state({ seg: 'done' }), 'ru', now)
    expect(rows.map((row) => [row.key, row.id, row.decision, row.round, row.when])).toEqual([
      ['r-1', id(1), 'reviewed', 2, '18 дек.'],
      ['r-5', id(1), 'needs_revision', 1, '14 дек.'],
    ])
    expect(counts.done).toBe(2)
    expect(db.to('work_reviews').find(({ method }) => method === 'GET')!.query).toMatchObject({
      reviewer_id: `eq.${teacher.id}`,
      'works.school_id': 'eq.binom',
      order: 'created_at.desc,id.asc',
    })
  })

  it('does not stop at a thousand', async () => {
    db.answers({
      works: ({ method, query }) => {
        if (method === 'HEAD') return { count: 1003 }
        return { rows: Array.from({ length: query.offset === '0' ? 1000 : 3 }, (_, n) => work(1, { id: id(n) })) }
      },
    })
    expect((await getReviewQueue(teacher, state(), 'ru', now)).rows).toHaveLength(1003)
  })
})

describe('getReviewWork', () => {
  const version = '2026-12-17T06:00:00.123456+00:00'
  const row = (change: object = {}) => ({
    status: 'submitted',
    reviewer_id: teacher.id,
    created_at: '2026-12-10T05:00:00+00:00',
    submitted_at: version,
    revision_count: 1,
    last_grade: null,
    defended_at: null,
    is_hidden: false,
    hidden_reason: null,
    author: person('Жанов Ербол'),
    asked: { display_name: 'Гульнара Сериковна' },
    teams: null,
    ...change,
  })
  const review = (decision: string, day: number, change: object = {}) => ({
    decision,
    grade: null,
    comment: null,
    defended_at: null,
    created_at: `2026-12-${day}T05:00:00+00:00`,
    reviewer: 'Гульнара Сериковна',
    ...change,
  })
  const content = (change: object = {}) => ({
    id: id(1),
    type: 'project',
    title: 'Умная теплица',
    summary: null,
    body: 'Описание',
    subject: 'physics',
    tags: ['датчики'],
    links: [{ url: 'https://example.org/map' }, { url: 'javascript:alert(1)' }],
    cover_path: null,
    author_label: 'Star-9',
    reviewed_at: null,
    defended: false,
    files: [
      {
        id: 'f-1',
        position: 1,
        file_name: 'Отчёт.pdf',
        mime_type: 'application/pdf',
        size_bytes: 2048,
        storage_path: 'secret/path.pdf',
      },
    ],
    reviews: [review('needs_revision', 14, { comment: 'Добавь источники' })],
    ...change,
  })
  const database = (stored: object | null, answered: object | null = content(), next: string | null = null) =>
    db.answers({
      works: ({ query }) =>
        query.id?.startsWith('neq') ? { rows: next ? [{ id: next }] : [] } : { rows: stored ? [stored] : [] },
      'rpc/get_work': { rows: answered },
    })
  const read = (viewer = teacher) => getReviewWork(viewer, id(1), 'ru')

  it('everything about the work, with the legal name and without a storage path', async () => {
    database(row(), content(), id(7))
    const found = await read()
    expect(found).toEqual({
      id: id(1),
      type: 'project',
      title: 'Умная теплица',
      description: 'Описание',
      subject: 'Физика',
      tags: ['датчики'],
      links: [{ url: 'https://example.org/map', label: 'example.org', kind: 'other' }],
      files: [{ id: 'f-1', position: 1, name: 'Отчёт.pdf', kind: 'pdf', sizeLabel: '2 кБ', thumbUrl: null }],
      status: 'submitted',
      round: 2,
      author: { name: 'Жанов Ербол', grade: '10 класс' },
      team: null,
      submittedOn: '17 дек.',
      version,
      askedReviewer: null,
      history: [
        {
          decision: 'needs_revision',
          mark: null,
          comment: 'Добавь источники',
          reviewer: 'Гульнара Сериковна',
          date: '14 дек.',
        },
      ],
      timeline: [
        { kind: 'submitted', date: '17 дек.' },
        { kind: 'needs_revision', date: '14 дек.' },
        { kind: 'created', date: '10 дек.' },
      ],
      lastMark: null,
      defendedOn: null,
      hidden: null,
      nextId: id(7),
    })
    expect(JSON.stringify(found)).not.toContain('secret')
  })

  it('the next one cannot be found: the page only lacks the link, and the log says why', async () => {
    database(row())
    const usual = db.reply.getMockImplementation()!
    db.reply.mockImplementation((call) => (call.query.id?.startsWith('neq') ? refused('slow', '57014') : usual(call)))
    expect(await read()).toMatchObject({ id: id(1), nextId: null })
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'reviews.next', code: '57014' }]])
  })

  it('reads the text after the version: what is on the screen is never older than what the decision is about', async () => {
    database(row())
    const answer = db.hold()
    const found = read()
    await new Promise((done) => setTimeout(done, 5))
    expect(db.calls.map(({ to }) => to)).toEqual(['works'])
    answer()
    await found
    expect(db.calls.map(({ to }) => to)).toContain('rpc/get_work')
  })

  it.each(['not-an-id', "'; drop table works", ''])('asks nothing about «%s»', async (wrong) => {
    expect(await getReviewWork(teacher, wrong, 'ru')).toBeNull()
    expect(db.calls).toEqual([])
  })
  it.each(others)('is nothing for everybody else', async (viewer) => {
    expect(await read(viewer)).toBeNull()
    expect(db.calls).toEqual([])
  })
  it('a work of another school, one that was taken back, and one taken back while it loads', async () => {
    database(null)
    expect(await read()).toBeNull()
    expect(db.to('works')[0]!.query).toMatchObject({ school_id: 'eq.binom', status: 'neq.draft', id: `eq.${id(1)}` })
    database(row(), null)
    expect(await read()).toBeNull()
  })

  it('a team has its name and its people, and somebody unknown a neutral word', async () => {
    database(
      row({
        teams: {
          name: 'Smart Astana',
          team_members: [
            { profiles: person('Сейткали Аружан', 9) },
            { profiles: null },
            { profiles: person(null, null, 'Тимур К.') },
          ],
        },
      }),
    )
    expect((await read())!.team).toEqual({
      name: 'Smart Astana',
      members: [
        { name: 'Сейткали Аружан', grade: '9 класс' },
        { name: 'Тимур К.', grade: null },
        { name: 'Ученик', grade: null },
      ],
    })
  })

  it('names the teacher whom the student asked, while the work waits and when it is somebody else', async () => {
    const asked = { reviewer_id: id(902), asked: { display_name: 'Нурлан Ахметович' } }
    database(row(asked))
    expect((await read())!.askedReviewer).toBe('Нурлан Ахметович')
    database(row({ ...asked, status: 'reviewed' }))
    expect((await read())!.askedReviewer).toBeNull()
    database(row({ ...asked, asked: null }))
    expect((await read())!.askedReviewer).toBeNull()
  })

  it('a defence recorded later is a date and no second round', async () => {
    database(
      row({ status: 'reviewed', last_grade: 5, defended_at: '2026-12-19T07:00:00+00:00' }),
      content({
        reviews: [
          review('reviewed', 19, { grade: 5, defended_at: '2026-12-19T07:00:00+00:00' }),
          review('reviewed', 18, { grade: 5, comment: 'Отлично' }),
          review('needs_revision', 16, { comment: 'Добавь источники' }),
        ],
      }),
    )
    const found = await read()
    expect(found!.history.map(({ decision, date, mark }) => [decision, date, mark])).toEqual([
      ['reviewed', '18 дек.', 5],
      ['needs_revision', '16 дек.', null],
    ])
    expect(found).toMatchObject({ lastMark: 5, defendedOn: '19 дек. 2026 г.' })
    expect(found!.timeline[0]).toEqual({ kind: 'defended', date: '19 дек.' })
  })

  it.each([
    [{ is_hidden: true, hidden_reason: 'reports' }, 'reports'],
    [{ is_hidden: true, hidden_reason: 'moderation' }, 'moderation'],
    [{ is_hidden: true, hidden_reason: null }, 'moderation'],
    [{ is_hidden: false, hidden_reason: null }, null],
  ])('%j is hidden by %s', async (stored, hidden) => {
    database(row(stored))
    expect((await read())!.hidden).toBe(hidden)
  })
})

describe('privacy', () => {
  it('nothing here asks for contacts, for a whole row or for who has complained', async () => {
    db.answers({
      works: ({ method, query }) =>
        method === 'HEAD'
          ? { count: 1 }
          : { rows: query.select === 'id' ? [] : [work(1), work(2)].slice(0, query.id ? 1 : 2) },
      'rpc/get_work': { rows: null },
    })
    await getTeacherInbox(deputy, 'ru', now)
    await getInboxDot(deputy, now)
    for (const seg of ['waiting', 'mine', 'done'] as const)
      await getReviewQueue(deputy, { seg, type: null, subject: null, grade: null, round: null }, 'ru', now)
    await getReviewWork(deputy, id(1), 'ru')
    const columns = db.calls.map(({ query }) => query.select ?? '').join(' ')
    expect(columns).not.toMatch(/\*|email|phone|birth|parent|contact|telegram|reporter|online_url|dispute|join_code/)
  })
})
