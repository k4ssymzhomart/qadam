import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refused, restDb } from '../reviews/rest-db'

// The numbers of a school, of the platform and of the portal (P5 §6.2.5, §6.2.13, §6.2.14). `stats()` itself is pgTAP's.
const db = restDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { getAdminStats, getPortalCounters, getSchoolStats, getUsersByRole } = await import('@/features/stats/queries')

const totals = {
  students: 210,
  teachers: 14,
  participants: 96,
  volunteer_hours: 412.5,
  initiatives: 18,
  projects: 31,
  research: 9,
  certificates: 120,
  hackathons: 2,
}
const forStaff = {
  ...totals,
  dau: 40,
  wau: 120,
  mau: 180,
  pending_reviews: 3,
  pending_teachers: 1,
  unverified_students: 7,
  pending_proposals: 2,
  open_reports: 4,
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.calls.length = 0
})

describe('getSchoolStats', () => {
  it('sorts the answer into totals, activity and queues', async () => {
    db.answers({ 'rpc/stats': { rows: forStaff } })
    expect(await getSchoolStats('binom')).toEqual({
      totals,
      active: { dau: 40, wau: 120, mau: 180 },
      queues: { works: 3, teachers: 1, students: 7, proposals: 2, reports: 4 },
    })
    expect(db.calls).toMatchObject([{ to: 'rpc/stats', body: { p_school_id: 'binom' } }])
  })

  it('asks for the whole platform without a school', async () => {
    db.answers({ 'rpc/stats': { rows: forStaff } })
    await getSchoolStats(null)
    expect(db.calls).toMatchObject([{ to: 'rpc/stats', body: {} }])
  })

  it('a reader who gets only the totals sees zeros behind them, never a hole', async () => {
    db.answers({ 'rpc/stats': { rows: totals } })
    expect(await getSchoolStats('binom')).toEqual({
      totals,
      active: { dau: 0, wau: 0, mau: 0 },
      queues: { works: 0, teachers: 0, students: 0, proposals: 0, reports: 0 },
    })
  })

  it('an error reaches the error page with its code', async () => {
    db.answers({ 'rpc/stats': refused('boom', 'XX000') })
    await expect(getSchoolStats('binom')).rejects.toThrow('stats: XX000')
  })
})

describe('getAdminStats', () => {
  it('counts every active school and calls it by its name in the reader’s language', async () => {
    db.answers({
      schools: {
        rows: [
          { id: 'a', name_ru: 'Школа А', name_kk: 'А мектебі', name_en: null },
          { id: 'b', name_ru: 'Школа Б', name_kk: null, name_en: 'School B' },
        ],
      },
      'rpc/stats': ({ body }) => ({
        rows: { ...forStaff, students: (body as { p_school_id: string }).p_school_id === 'a' ? 1 : 2 },
      }),
    })
    const schools = await getAdminStats('kk')
    expect(schools.map(({ id, name, stats }) => [id, name, stats.totals.students])).toEqual([
      ['a', 'А мектебі', 1],
      ['b', 'Школа Б', 2],
    ])
    expect(db.to('schools')[0]!.query).toMatchObject({ is_active: 'eq.true' })
  })
})

describe('getUsersByRole', () => {
  it('counts all five roles and loads nobody', async () => {
    const people = { student: 210, teacher: 12, school_admin: 2, committee: 3, admin: 1 }
    db.answers({ profiles: ({ query }) => ({ count: people[query.role!.slice(3) as keyof typeof people] }) })
    expect(await getUsersByRole()).toEqual(people)
    expect(db.calls.map(({ method }) => method)).toEqual(Array(5).fill('HEAD'))
    // Also people who have not finished the first steps: the numbers are those of `group by role`
    expect(db.calls.every(({ query }) => Object.keys(query).sort().join() === 'role,select')).toBe(true)
  })

  it('does not take a failed count for zero', async () => {
    db.answers({ profiles: ({ query }) => (query.role === 'eq.admin' ? refused('boom', 'XX000') : { count: 1 }) })
    await expect(getUsersByRole()).rejects.toThrow('stats.roles')
  })
})

describe('getPortalCounters', () => {
  it('has three round numbers for a guest', async () => {
    db.answers({ 'rpc/stats': { rows: totals } })
    expect(await getPortalCounters()).toEqual({ hours: 412.5, works: 40, actions: 18 })
    expect(db.calls).toMatchObject([{ to: 'rpc/stats', body: {} }])
  })

  it.each([
    ['hours', { volunteer_hours: 9.5 }],
    ['works', { projects: 5, research: 4 }],
    ['actions', { initiatives: 9 }],
  ])('says nothing while the %s are few', async (_name, few) => {
    db.answers({ 'rpc/stats': { rows: { ...totals, ...few } } })
    expect(await getPortalCounters()).toBeNull()
  })

  it('never breaks the first page of the app', async () => {
    db.answers({ 'rpc/stats': refused('boom', 'XX000') })
    expect(await getPortalCounters()).toBeNull()
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'stats.portal', code: 'XX000' }]])
  })
})
