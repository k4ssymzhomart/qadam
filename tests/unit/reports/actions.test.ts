import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refused, restDb, type Reply } from '../reviews/rest-db'

// What the school decides about a report (P5-S8, G2). `createReport` has its own file: tests/unit/works/report-action.test.ts.
const me = '10000000-0000-4000-a000-000000000002'
const work = '50000000-0000-4000-a000-000000000002'
const now = new Date('2026-12-20T09:00:00Z')

const db = restDb()
const refresh = vi.fn()
const flushTelegram = vi.fn()
const requireViewer = vi.fn()
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/server', () => ({ after: (task: () => void) => task() }))
vi.mock('@/features/analytics/track', () => ({ track: vi.fn() }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { hideReportedWork, keepReportedItem, showWorkAgain } = await import('@/features/reports/actions')

const DONE = { ok: true, data: undefined }
const refusedWith = (key: string) => ({ ok: false, error: { key } })
const deputy = { id: me, role: 'school_admin', schoolId: 'binom', isStaff: true, isSchoolAdmin: true, isAdmin: false }

/** How the reports of the item stand */
const OPEN = { status: 'open', resolved_by: null, resolved_at: null }
const decided = (change: object = {}) => ({
  status: 'resolved',
  resolved_by: me,
  resolved_at: '2026-12-20T08:59:00+00:00',
  ...change,
})
/** `closed`: how many reports the update has closed; `told`: the reason the author has got last */
function database(given: {
  stand?: object | null
  closed?: number | Reply
  moderate?: Reply
  works?: object | null
  told?: string | null
}) {
  const { stand = OPEN, closed = 1, moderate, works, told = 'Личные данные в файле' } = given
  db.answers({
    reports: ({ method }) => {
      if (method === 'HEAD') return { count: stand === OPEN ? 2 : 0 }
      if (method === 'GET') return { rows: stand ? [stand] : [] }
      return typeof closed === 'number' ? { rows: Array.from({ length: closed }, (_, n) => ({ id: n })) } : closed
    },
    works: { rows: works ? [works] : [] },
    audit_log: { rows: told ? [{ reason: told }] : [] },
    'rpc/moderate_work': moderate ?? { rows: null },
  })
}
const nothingWritten = () => expect(db.writes()).toEqual([])

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now, toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  requireViewer.mockResolvedValue(deputy)
  db.calls.length = 0
})
afterEach(() => {
  vi.useRealTimers()
})

describe.each([
  ['hideReportedWork', hideReportedWork, { workId: work, reason: 'Личные данные' }],
  ['keepReportedItem', keepReportedItem, { targetType: 'work', targetId: work }],
  ['showWorkAgain', showWorkAgain, { workId: work }],
])('%s', (_name, action, input) => {
  it.each([
    ['a teacher', { ...deputy, role: 'teacher', isSchoolAdmin: false }],
    ['a student', { ...deputy, role: 'student', isStaff: false, isSchoolAdmin: false }],
    ['a committee', { ...deputy, role: 'committee', isStaff: false, isSchoolAdmin: false }],
  ])('is not for %s', async (_who, viewer) => {
    requireViewer.mockResolvedValue(viewer)
    expect(await action(input)).toEqual(refusedWith('errors.forbidden'))
    expect(db.calls).toEqual([])
  })
  it.each([null, {}, { ...input, workId: 'x', targetId: 'x' }])('refuses %j', async (wrong) => {
    expect(await action(wrong)).toMatchObject({ ok: false, error: { key: 'errors.invalid_input' } })
    expect(db.calls).toEqual([])
  })
})

describe('hideReportedWork', () => {
  const hide = (reason = ' Личные данные  в файле ') => hideReportedWork({ workId: work, reason })

  it('hides the work, tells the author why, and answers everybody who has reported it, without the reason', async () => {
    database({ closed: 3 })
    expect(await hide()).toEqual(DONE)
    expect(db.writes()).toMatchObject([
      { to: 'rpc/moderate_work', body: { p_work_id: work, p_hidden: true, p_reason: 'Личные данные в файле' } },
      {
        to: 'reports',
        method: 'PATCH',
        body: { status: 'resolved' },
        query: { target_type: 'eq.work', target_id: `eq.${work}`, status: 'eq.open' },
      },
    ])
    // Whoever has complained reads their own report, and the reason may name somebody
    expect(db.writes()[1]!.body).toEqual({ status: 'resolved' })
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each(['', 'ой', 'я'.repeat(301)])('needs a reason of 3 to 300 characters', async (reason) => {
    expect(await hide(reason)).toEqual({ ok: false, error: { key: 'teacher.school.reasonHint', field: 'reason' } })
    expect(db.calls).toEqual([])
  })

  it('a colleague has decided: nothing is hidden, the author hears nothing, and the queue is read again', async () => {
    for (const given of [
      { stand: decided({ status: 'dismissed', resolved_by: 'colleague' }) },
      { stand: decided({ resolved_by: 'colleague' }) },
      { stand: decided(), told: 'Другая причина' }, // mine, but the author reads something else
      { stand: decided(), told: null },
      { stand: decided({ resolved_at: '2026-12-20T08:00:00+00:00' }) },
    ]) {
      vi.clearAllMocks()
      database(given)
      expect(await hide()).toEqual(refusedWith('admin.alreadyDecided'))
      expect(refresh).toHaveBeenCalledOnce()
    }
    nothingWritten()
  })

  it('a second tap after a lost answer is fine, and the author is not told twice', async () => {
    database({ stand: decided() })
    expect(await hide()).toEqual(DONE)
    nothingWritten()
  })

  it('nobody has reported this work: it is not in the queue', async () => {
    database({ stand: null })
    expect(await hide()).toEqual(refusedWith('errors.forbidden'))
    nothingWritten()
  })

  it('a refusal of the database hides nothing and closes nothing', async () => {
    database({ moderate: refused('forbidden', '42501') })
    expect(await hide()).toEqual(refusedWith('errors.forbidden'))
    expect(db.writes()).toHaveLength(1)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('the reports did not close: the page shows it, and the words ask to try again', async () => {
    database({ closed: refused('boom', 'XX000') })
    expect(await hide()).toEqual(refusedWith('errors.generic'))
    expect(refresh).toHaveBeenCalledOnce()
    // Neither the reason nor the work goes to the log
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'reports.hide.close', code: 'XX000' }]])
  })
})

describe('keepReportedItem', () => {
  const seen = '2026-12-19T05:00:00.123456+00:00'
  const keep = (change: object = {}) => keepReportedItem({ targetType: 'work', targetId: work, seen, ...change })

  it('closes what was on the screen: a report that came since stays in the queue', async () => {
    database({ closed: 2 })
    expect(await keep()).toEqual(DONE)
    expect(db.writes()).toMatchObject([
      {
        to: 'reports',
        method: 'PATCH',
        body: { status: 'dismissed' },
        query: { target_type: 'eq.work', target_id: `eq.${work}`, status: 'eq.open', created_at: `lte.${seen}` },
      },
    ])
    expect(flushTelegram).toHaveBeenCalledOnce() // the people who have reported it
    expect(refresh).toHaveBeenCalledOnce()
  })

  it.each(['work', 'initiative', 'team', 'hackathon', 'profile'])('takes a report of a %s', async (targetType) => {
    database({})
    expect(await keep({ targetType })).toEqual(DONE)
    expect(db.writes()[0]!.query.target_type).toBe(`eq.${targetType}`)
  })

  it('closes every open report when the screen does not say what it has shown', async () => {
    database({})
    expect(await keep({ seen: undefined })).toEqual(DONE)
    expect(db.writes()[0]!.query).not.toHaveProperty('created_at')
    expect(await keep({ seen: 'yesterday' })).toMatchObject({ ok: false, error: { field: 'seen' } })
  })

  it('no row: decided by a colleague, by me a minute ago, or never reported', async () => {
    const mine = decided({ status: 'dismissed' })
    database({ closed: 0, stand: { ...mine, resolved_by: 'colleague' } })
    expect(await keep()).toEqual(refusedWith('admin.alreadyDecided'))
    database({ closed: 0, stand: decided() }) // hidden in another tab
    expect(await keep()).toEqual(refusedWith('admin.alreadyDecided'))
    expect(refresh).toHaveBeenCalledTimes(2)
    database({ closed: 0, stand: mine })
    expect(await keep()).toEqual(DONE)
    database({ closed: 0, stand: null })
    expect(await keep()).toEqual(refusedWith('errors.forbidden'))
    expect(flushTelegram).not.toHaveBeenCalled()
  })

  it('an error of the database has no details', async () => {
    database({ closed: refused(`boom ${work}`, 'XX000') })
    expect(await keep()).toEqual(refusedWith('errors.generic'))
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'reports.keep', code: 'XX000' }]])
  })
})

describe('showWorkAgain', () => {
  const show = () => showWorkAgain({ workId: work })

  it('shows a work again that the school has hidden', async () => {
    database({ stand: null, works: { is_hidden: true } })
    expect(await show()).toEqual(DONE)
    expect(db.writes()).toMatchObject([{ to: 'rpc/moderate_work', body: { p_work_id: work, p_hidden: false } }])
    expect(refresh).toHaveBeenCalledOnce()
  })
  it('is done when a colleague was faster', async () => {
    database({ stand: null, works: { is_hidden: false } })
    expect(await show()).toEqual(DONE)
    nothingWritten()
    expect(refresh).toHaveBeenCalledOnce()
  })
  it('does not lift the hold of a report that nobody has decided on', async () => {
    database({ works: { is_hidden: true } })
    expect(await show()).toEqual(refusedWith('teacher.review.reportsFirst'))
    nothingWritten()
  })
  it('a work that is not there', async () => {
    database({ stand: null, works: null })
    expect(await show()).toEqual(refusedWith('errors.work_not_found'))
    nothingWritten()
  })
  it('a refusal of the database', async () => {
    database({ stand: null, works: { is_hidden: true }, moderate: refused('forbidden', '42501') })
    expect(await show()).toEqual(refusedWith('errors.forbidden'))
    expect(refresh).not.toHaveBeenCalled()
  })
})
