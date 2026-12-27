import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refused, restDb, type Reply } from './rest-db'

// What a teacher decides (P5 §5.6): the first decision wins, it counts only for the version that was read (G3), and neither the
// mark nor the comment is told to anybody but the database.
const me = '10000000-0000-4000-a000-000000000003'
const id = '50000000-0000-4000-a000-000000000003'
const next = '50000000-0000-4000-a000-000000000007'
const version = '2026-12-18T09:00:00.123456+00:00'
const now = new Date('2026-12-20T09:00:00Z')

const db = restDb()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const refresh = vi.fn()
const flushTelegram = vi.fn()
const requireViewer = vi.fn()
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/server', () => ({ after: (work: () => void) => work() }))
vi.mock('next-intl/server', () => ({ getTranslations: vi.fn() }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { reviewWork } = await import('@/features/reviews/actions')

const teacher = { id: me, role: 'teacher', schoolId: 'binom', isStaff: true, isAdmin: false, locale: 'ru' }
const accept = {
  workId: id,
  expected: 'submitted',
  version,
  decision: 'reviewed',
  grade: 5,
  comment: ' Отличная работа ',
  defended: false,
  defendedOn: null,
}
const giveBack = { ...accept, decision: 'needs_revision', grade: null, comment: 'Добавь источники' }
const defence = {
  ...accept,
  expected: 'reviewed',
  grade: null,
  comment: null,
  defended: true,
  defendedOn: '2026-12-19',
}

const stored = (change: object = {}) => ({
  status: 'submitted',
  defended_at: null,
  last_grade: null,
  submitted_at: version,
  revision_count: 0,
  school_id: 'binom',
  ...change,
})
/** My decision, a minute ago */
const mine = (change: object = {}) => ({
  id: 'r-1',
  reviewer_id: me,
  decision: 'reviewed',
  grade: 5,
  comment: 'Отличная работа',
  defended_at: null,
  created_at: '2026-12-20T08:59:00+00:00',
  reviewer: { display_name: 'Гульнара Сериковна' },
  ...change,
})
const colleague = mine({ reviewer_id: 'somebody', reviewer: { display_name: 'Нурлан Ахметович' } })

/**
 * `work`: as it is before the decision, `later`: when it is looked at again. `last`: its newest review. `waits`: another work
 * in the queue.
 */
function database(given: {
  work?: object | null
  later?: object | null
  last?: object | null
  waits?: string
  review?: Reply
  issued?: number
}) {
  const { work = stored(), later = work, last = null, waits, review, issued = 0 } = given
  let looks = 0
  const one = (row: object | null) => ({ rows: row ? [row] : [] })
  db.answers({
    works: ({ query }) => {
      if (query.id?.startsWith('neq.')) return one(waits ? { id: waits } : null)
      looks += 1
      return one(looks === 1 ? work : later)
    },
    work_reviews: one(last),
    certificates: { count: issued },
    'rpc/review_work': review ?? { rows: { status: 'reviewed', review_id: 'r-1', certificate_codes: [] } },
  })
}
const decided = () => db.to('rpc/review_work')

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  requireViewer.mockResolvedValue(teacher)
  db.calls.length = 0
})
afterEach(() => {
  vi.useRealTimers()
})

describe('reviewWork', () => {
  it('«Принять работу»: the mark and the tidied comment, for the version that was read, letter by letter', async () => {
    database({ waits: next })
    expect(await reviewWork(accept)).toEqual({
      ok: true,
      data: { status: 'reviewed', certificates: 0, nextWorkId: next },
    })
    expect(decided().map(({ body }) => body)).toEqual([
      {
        p_work_id: id,
        p_decision: 'reviewed',
        p_grade: 5,
        p_comment: 'Отличная работа',
        p_defended: false,
        p_submitted_at: version,
        p_expected: 'submitted',
      },
    ])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
    // The oldest other one of the same school
    expect(db.to('works').at(-1)!.query).toMatchObject({
      school_id: 'eq.binom',
      status: 'eq.submitted',
      id: `neq.${id}`,
      order: 'submitted_at.asc,id.asc',
      limit: '1',
    })
  })

  it('«На доработку»: no mark goes along, even when the panel still holds one', async () => {
    database({ review: { rows: { status: 'needs_revision', review_id: 'r-1', certificate_codes: [] } } })
    expect(await reviewWork({ ...giveBack, grade: 4, defended: true, defendedOn: '2026-12-19' })).toEqual({
      ok: true,
      data: { status: 'needs_revision', certificates: 0, nextWorkId: null },
    })
    expect(decided()[0]!.body).toEqual({
      p_work_id: id,
      p_decision: 'needs_revision',
      p_comment: 'Добавь источники',
      p_defended: false,
      p_submitted_at: version,
      p_expected: 'submitted',
    })
  })

  it('«Отметить защиту» sends the mark of the work again, and everybody of the team has a certificate', async () => {
    database({
      work: stored({ status: 'reviewed', last_grade: 4, revision_count: 1 }),
      review: { rows: { status: 'reviewed', review_id: 'r-2', certificate_codes: ['QDM-AAAA-AAAA', 'QDM-BBBB-BBBB'] } },
    })
    expect(await reviewWork(defence)).toMatchObject({ ok: true, data: { certificates: 2 } })
    expect(decided()[0]!.body).toMatchObject({
      p_grade: 4,
      p_defended: true,
      p_defended_on: '2026-12-19',
      p_expected: 'reviewed',
    })
    expect(track.mock.calls.map(([event, props]) => [event, props])).toEqual([
      ['work_reviewed', { outcome: 'reviewed', round: 2, turnaround_hours_bucket: '24-71' }],
      ['certificate_issued', { kind: 'project_defense' }],
      ['certificate_issued', { kind: 'project_defense' }],
    ])
  })

  it('«Вернуть на доработку» of an accepted and defended work counts no certificate again', async () => {
    database({
      work: stored({ status: 'reviewed', defended_at: '2026-12-19T07:00:00+00:00', last_grade: 5 }),
      review: { rows: { status: 'needs_revision', review_id: 'r-3', certificate_codes: [] } },
    })
    expect(await reviewWork({ ...giveBack, expected: 'reviewed' })).toMatchObject({ ok: true })
    expect(track.mock.calls.map(([event]) => event)).toEqual(['work_reviewed'])
  })

  it('counts the outcome, the round and how long it took, and never the mark, the comment or a title', async () => {
    database({ work: stored({ revision_count: 2 }) })
    await reviewWork(accept)
    expect(track.mock.calls).toEqual([
      [
        'work_reviewed',
        { outcome: 'reviewed', round: 3, turnaround_hours_bucket: '24-71' },
        { userId: me, role: 'teacher', schoolId: 'binom', locale: 'ru' },
      ],
    ])
    database({ review: refused('boom: Отличная работа, 5', 'XX000') })
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'errors.generic' } })
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'reviews.review', code: 'XX000' }]])
  })

  it('names every mistake of the panel before the database is asked', async () => {
    expect(await reviewWork({ ...accept, grade: null })).toEqual({
      ok: false,
      error: { key: 'teacher.review.markRequired', field: 'grade' },
    })
    expect(await reviewWork({ ...giveBack, comment: '  ' })).toEqual({
      ok: false,
      error: { key: 'teacher.review.commentRequired', field: 'comment' },
    })
    expect(await reviewWork({ ...accept, defended: true, defendedOn: '2026-12-21' })).toEqual({
      ok: false,
      error: { key: 'teacher.review.dateInFuture', field: 'defendedOn' },
    })
    for (const wrong of [null, {}, { ...accept, version: undefined }, { ...accept, workId: 'x' }])
      expect(await reviewWork(wrong)).toMatchObject({ ok: false, error: { key: 'errors.invalid_input' } })
    expect(db.calls).toEqual([])
    expect(requireViewer).not.toHaveBeenCalled()
  })

  it.each([
    ['a student', { ...teacher, role: 'student', isStaff: false }],
    ['an unconfirmed teacher', { ...teacher, isStaff: false }],
    ['a committee', { ...teacher, role: 'committee', isStaff: false }],
  ])('%s decides nothing', async (_name, viewer) => {
    requireViewer.mockResolvedValue(viewer)
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'errors.forbidden' } })
    expect(db.calls).toEqual([])
  })

  it('a defence before the first sending is a mistake in the date', async () => {
    database({ review: refused('invalid_input', '22023') })
    expect(await reviewWork({ ...accept, defended: true, defendedOn: '2026-12-01' })).toEqual({
      ok: false,
      error: { key: 'teacher.review.dateBeforeSubmit', field: 'defendedOn' },
    })
    expect(track).not.toHaveBeenCalled()
  })

  it('a refusal of the database has its words', async () => {
    database({ review: refused('forbidden', '42501') })
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'errors.forbidden' } })
  })
})

describe('the student has been faster', () => {
  it.each([
    ['taken back', null],
    ['a draft that this reader sees', stored({ status: 'draft' })],
  ])('%s: the reason stays on the screen, so nothing is read again', async (_name, work) => {
    database({ work })
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'teacher.review.withdrawn' } })
    expect(decided()).toEqual([])
    expect(refresh).not.toHaveBeenCalled()
  })
  it('taken back between the two calls', async () => {
    database({ review: refused('work_not_found', 'P0002') })
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'teacher.review.withdrawn' } })
    database({ review: refused('not_reviewable'), later: null })
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'teacher.review.withdrawn' } })
    expect(refresh).not.toHaveBeenCalled()
  })

  const changed = { ok: false, error: { key: 'errors.work_changed' } }
  it('taken back, changed and sent again: nobody has read this version, so nothing is decided', async () => {
    // Later by a microsecond, which a Date could not tell
    database({ work: stored({ submitted_at: '2026-12-18T09:00:00.123457+00:00' }) })
    expect(await reviewWork(accept)).toEqual(changed)
    expect(decided()).toEqual([])
    expect(refresh).toHaveBeenCalledOnce()
  })
  it('sent again between the two calls', async () => {
    database({ review: refused('work_changed') })
    expect(await reviewWork(accept)).toEqual(changed)
    expect(refresh).toHaveBeenCalledOnce()
    expect(track).not.toHaveBeenCalled()
  })
  it('an accepted work that a colleague has returned, and that is here again', async () => {
    database({ work: stored({ submitted_at: '2026-12-20T08:00:00+00:00', revision_count: 1 }), last: colleague })
    expect(await reviewWork(defence)).toEqual(changed)
    expect(decided()).toEqual([])
  })
})

describe('somebody has decided already', () => {
  const already = { ok: false, error: { key: 'teacher.review.alreadyDone', values: { name: 'Нурлан Ахметович' } } }

  it('before I opened the panel: nothing changes, and the screen says who', async () => {
    database({ work: stored({ status: 'reviewed' }), last: colleague })
    expect(await reviewWork(accept)).toEqual(already)
    expect(decided()).toEqual([])
    expect(refresh).toHaveBeenCalledOnce()
    expect(track).not.toHaveBeenCalled()
  })
  it('in the same moment: the database lets one through', async () => {
    database({ review: refused('not_reviewable'), later: stored({ status: 'needs_revision' }), last: colleague })
    expect(await reviewWork(accept)).toEqual(already)
    expect(track).not.toHaveBeenCalled()
  })
  it('the defence is there', async () => {
    database({
      work: stored({ status: 'reviewed', defended_at: '2026-12-19T07:00:00+00:00', last_grade: 5 }),
      last: colleague,
    })
    expect(await reviewWork(defence)).toEqual(already)
    expect(decided()).toEqual([])
  })
  it('somebody without a name for this school', async () => {
    for (const last of [mine({ reviewer_id: null, reviewer: null }), null]) {
      database({ work: stored({ status: 'reviewed' }), last })
      expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'teacher.initiatives.decided' } })
    }
  })

  it('it was me, and the answer got lost: done, and nothing is counted twice', async () => {
    database({ work: stored({ status: 'reviewed' }), last: mine(), waits: next, issued: 3 })
    expect(await reviewWork(accept)).toEqual({
      ok: true,
      data: { status: 'reviewed', certificates: 3, nextWorkId: next },
    })
    expect(db.to('certificates')).toMatchObject([{ method: 'HEAD', query: { review_id: 'eq.r-1' } }])
    expect(decided()).toEqual([])
    expect(track).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledOnce()
  })
  it('the same for a work that was sent back and for a defence', async () => {
    const back = mine({ decision: 'needs_revision', grade: null, comment: 'Добавь источники' })
    database({ work: stored({ status: 'needs_revision' }), last: back })
    expect(await reviewWork(giveBack)).toMatchObject({ ok: true, data: { status: 'needs_revision' } })
    const defended = { status: 'reviewed', last_grade: 5, defended_at: '2026-12-19T07:00:00+00:00' }
    database({ work: stored(defended), last: mine({ comment: null, defended_at: defended.defended_at }) })
    expect(await reviewWork(defence)).toMatchObject({ ok: true })
  })
  it.each([
    ['another mark', { grade: 4 }],
    ['another comment', { comment: 'Хорошо' }],
    ['with a defence', { defended_at: '2026-12-20T07:00:00+00:00' }],
    ['hours ago', { created_at: '2026-12-20T05:00:00+00:00' }],
  ])('it was me, but %s: that decision stands', async (_name, change) => {
    database({ work: stored({ status: 'reviewed' }), last: mine(change) })
    expect(await reviewWork(accept)).toEqual({
      ok: false,
      error: { key: 'teacher.review.alreadyDone', values: { name: 'Гульнара Сериковна' } },
    })
  })
})

describe('the database does not answer', () => {
  it('before the decision: nothing is written', async () => {
    db.answers({ works: refused('boom', 'XX000') })
    expect(await reviewWork(accept)).toEqual({ ok: false, error: { key: 'errors.generic' } })
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'reviews.read', code: 'XX000' }]])
    expect(decided()).toEqual([])
  })
  it('after the decision: it stands, only the link to the next work is missing', async () => {
    database({})
    const answer = db.reply.getMockImplementation()!
    db.reply.mockImplementation((call) => (call.query.id?.startsWith('neq.') ? refused('boom', 'XX000') : answer(call)))
    expect(await reviewWork(accept)).toEqual({
      ok: true,
      data: { status: 'reviewed', certificates: 0, nextWorkId: null },
    })
  })
})
