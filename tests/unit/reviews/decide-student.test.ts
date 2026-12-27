import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActionResult } from '@/lib/errors'
import { refused, restDb } from './rest-db'

// «Подтвердить» and «Не наш ученик» in the inbox (P5-S1): a colleague may have answered while the page was open.
const db = restDb()
const order: string[] = []
const refresh = vi.fn(() => void order.push('refresh'))
const verifyStudent = vi.fn<(input: unknown) => Promise<ActionResult>>()
let viewer = { id: 'me', isStaff: true }
vi.mock('next/cache', () => ({ refresh }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('@/features/admin/actions', () => ({ verifyStudent }))
const { decideStudent } = await import('@/features/reviews/decide-student')

const userId = '10000000-0000-4000-a000-000000000001'
const student = (school_verified_at: string | null, membership_declined_at: string | null = null) =>
  db.answers({ profiles: { rows: [{ school_verified_at, profile_private: { membership_declined_at } }] } })
const YESTERDAY = '2026-12-26T09:00:00+00:00'
const decided = { ok: false, error: { key: 'admin.alreadyDecided' } }

beforeEach(() => {
  vi.resetAllMocks()
  verifyStudent.mockResolvedValue({ ok: true, data: undefined })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  viewer = { id: 'me', isStaff: true }
  db.calls.length = 0
})

describe('decideStudent', () => {
  it.each([true, false])('hands the decision on while the student waits (%s)', async (verified) => {
    student(null)
    expect(await decideStudent({ userId, verified })).toEqual({ ok: true, data: undefined })
    expect(verifyStudent).toHaveBeenCalledExactlyOnceWith({ userId, verified })
    expect(db.calls.map(({ to, query }) => [to, query.id])).toEqual([['profiles', `eq.${userId}`]])
    // no name, address or number is read for this
    expect(db.calls[0]!.query.select).toBe(
      'school_verified_at,profile_private!profile_private_user_id_fkey(membership_declined_at)',
    )
  })

  it('does not take back what a colleague has just confirmed', async () => {
    student(YESTERDAY)
    expect(await decideStudent({ userId, verified: false })).toEqual(decided)
    expect(verifyStudent).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it('does not confirm whom a colleague has just turned away', async () => {
    student(null, YESTERDAY)
    expect(await decideStudent({ userId, verified: true })).toEqual(decided)
    expect(verifyStudent).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('the same answer twice is one answer, and the row goes', async () => {
    student(YESTERDAY)
    expect(await decideStudent({ userId, verified: true })).toEqual({ ok: true, data: undefined })
    student(null, YESTERDAY)
    expect(await decideStudent({ userId, verified: false })).toEqual({ ok: true, data: undefined })
    expect(verifyStudent).not.toHaveBeenCalled()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('a student who has left the school is nothing to decide about', async () => {
    db.answers({ profiles: { rows: [] } })
    expect(await decideStudent({ userId, verified: true })).toEqual(decided)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('decides nothing without an answer from the database', async () => {
    db.answers({ profiles: refused('timeout', '57014') })
    expect(await decideStudent({ userId, verified: true })).toMatchObject({ ok: false })
    expect(verifyStudent).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'inbox.student', code: '57014' }]])
  })

  it('leaves the refusal of everybody else to verifyStudent, without a question to the database', async () => {
    verifyStudent.mockResolvedValue({ ok: false, error: { key: 'errors.forbidden' } })
    viewer = { id: 'me', isStaff: false }
    expect(await decideStudent({ userId, verified: true })).toMatchObject({ ok: false })
    viewer = { id: 'me', isStaff: true }
    await decideStudent({ userId: 'x', verified: true })
    expect(verifyStudent).toHaveBeenCalledTimes(2)
    expect(db.calls).toEqual([])
  })
})
