import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockDb, refused, type Answer } from '../teams/mock-db'

// «Пожаловаться» (P4-S20): one report for one reason, the words for a refusal, and nothing anywhere that says who it was.
const me = '22222222-2222-4222-8222-222222222222'
const target = '50000000-0000-4000-a000-000000000001'
const viewer = { id: me, role: 'student', schoolId: 's', grade: 10, locale: 'kk' }

const db = mockDb()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const requireViewer = vi.fn()
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/server', () => ({ after: (work: () => void) => work() }))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { createReport } = await import('@/features/reports/actions')

const DONE = { ok: true, data: undefined }
const report = { targetType: 'work', targetId: target, reason: 'plagiarism', details: '' }
/** `mine`: open reports of this person on the same thing for the same reason, the newest first */
const database = (mine: { details: string | null; created_at: string }[], insert: Answer = {}) =>
  db.answer.mockImplementation(({ op }) => (op === 'select' ? { data: mine } : insert))

beforeEach(() => {
  vi.resetAllMocks()
  requireViewer.mockResolvedValue(viewer)
  vi.useFakeTimers({ now: new Date('2026-12-10T05:00:00Z'), toFake: ['Date'] })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
})

describe('createReport', () => {
  it('writes the report, and the database adds whose it is', async () => {
    database([])
    expect(
      await createReport({ ...report, details: '  Это текст из сети ', reporterId: 'x', status: 'dismissed' }),
    ).toEqual(DONE)
    expect(db.writes()).toMatchObject([{ op: 'insert', table: 'reports' }])
    expect(db.writes()[0]!.values).toEqual({
      target_type: 'work',
      target_id: target,
      reason: 'plagiarism',
      details: 'Это текст из сети',
    })
    expect(flushTelegram).toHaveBeenCalledOnce() // the trigger has written to the deputy heads
  })

  it('counts the reason and the role, but neither the person nor the grade', async () => {
    database([])
    await createReport(report)
    expect(track.mock.calls).toEqual([
      ['report_created', { reason: 'plagiarism' }, { role: 'student', schoolId: 's', locale: 'kk' }],
    ])
  })

  it('names every mistake of the sheet before the database is asked', async () => {
    expect(await createReport({ ...report, reason: null, details: 'я'.repeat(301) })).toEqual({
      ok: false,
      error: {
        key: 'common.report.reasonMissing',
        field: 'reason',
        more: [{ key: 'common.report.detailsMax', values: { n: '300' }, field: 'details' }],
      },
    })
    expect(await createReport({ ...report, targetType: 'profile' })).toMatchObject({
      error: { key: 'errors.invalid_input', field: 'targetType' },
    })
    expect(db.queries).toEqual([])
  })

  it('a second tap after a lost answer is fine, and is neither written nor counted again', async () => {
    database([{ details: null, created_at: '2026-12-10T04:51:00Z' }])
    expect(await createReport(report)).toEqual(DONE)
    expect(db.writes()).toEqual([])
    expect(track).not.toHaveBeenCalled()
    // RLS gives the own ones; the column that names the reporter is not readable
    expect(db.queries[0]!.filters).toEqual({
      target_type: 'work',
      target_id: target,
      reason: 'plagiarism',
      status: 'open',
    })
  })

  it.each([{ isSchoolAdmin: true }, { isAdmin: true }])(
    '%o reads the reports of others, so nothing is taken for the own one',
    async (role) => {
      database([{ details: null, created_at: '2026-12-10T04:51:00Z' }])
      requireViewer.mockResolvedValueOnce({ ...viewer, ...role })
      expect(await createReport(report)).toEqual(DONE)
      expect(db.queries.map(({ op }) => op)).toEqual(['insert'])
    },
  )

  it('later the school has it already, unless there is something new to say', async () => {
    const before = [{ details: 'Это из сети', created_at: '2026-12-09T05:00:00Z' }]
    for (const details of ['', 'Это из сети']) {
      database(before)
      expect(await createReport({ ...report, details })).toEqual({ ok: false, error: { key: 'common.report.already' } })
    }
    expect(db.writes()).toEqual([])
    expect(await createReport({ ...report, details: 'Вот ссылка' })).toEqual(DONE)
    expect(db.writes()).toHaveLength(1)
  })

  it.each([
    ['rate_limited', 'P0001', 'common.report.tooMany'],
    ['cannot_report_own', 'P0001', 'errors.cannot_report_own'],
    ['new row violates row-level security policy', '42501', 'errors.forbidden'],
    ['fetch failed', '', 'errors.generic'],
  ])('%s has its words, and the log only a code', async (message, code, key) => {
    database([], refused(message, code))
    expect(await createReport(report)).toEqual({ ok: false, error: { key } })
    expect(track).not.toHaveBeenCalled()
    expect(flushTelegram).not.toHaveBeenCalled()
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'reports.create', code }]])
  })
})
