import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockDb, refused, type Answer } from '../teams/mock-db'

// «Завершить и выдать грамоты» (P7-S4): what the organiser hears after the first tap, the second one and a colleague's.
const me = '22222222-2222-4222-8222-222222222222'
const hackathonId = '40000000-0000-4000-a000-000000000001'
const team = (n: number) => `30000000-0000-4000-a000-00000000000${n}`
const base = { id: me, schoolId: 's', locale: 'ru', grade: null, isStudentMember: false, isStaff: true, isAdmin: false }
const teacher = { ...base, role: 'teacher' }
let viewer = teacher

const db = mockDb()
const track = vi.fn<(event: string, props: unknown, who: unknown) => Promise<void>>()
const flushTelegram = vi.fn()
const refresh = vi.fn()
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: () => {
    throw new Error('finishing leads nowhere')
  },
}))
vi.mock('@/features/analytics/track', () => ({ track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { finishHackathon } = await import('@/features/hackathons/actions')

const places = { '1': team(1), '2': team(2) }
const certificate = (kind: string, recipient_id: string) => ({ kind, recipient_id })
const members = (...ids: string[]) => ({ team_members: ids.map((user_id) => ({ user_id })) })
/** What the database holds after the call, and what the call says */
const stage = (
  finish: Answer,
  rows: Partial<Record<'certificates' | 'hackathon_teams' | 'hackathons', Answer>> = {},
) => {
  db.rpc.mockImplementation((name) =>
    name === 'finish_hackathon' ? finish : { data: [{ team_id: team(1) }, { team_id: team(2) }] },
  )
  db.answer.mockImplementation(({ table }) => rows[table as keyof typeof rows])
}
const finished = (issued: number, certificates: number): Answer => ({
  data: { status: 'finished', places, certificates, issued },
})
const keyOf = (result: unknown) => (result as { error?: { key: string } }).error?.key

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
  viewer = teacher
})

describe('finishHackathon', () => {
  it('says how many certificates were issued and who was left out, and counts each one', async () => {
    stage(finished(3, 3), {
      certificates: { data: [certificate('award', 'a'), certificate('hackathon', 'a'), certificate('hackathon', 'b')] },
      hackathon_teams: {
        data: [
          { team_id: team(1), teams: members('a', 'gone') },
          { team_id: team(2), teams: members('b') },
          // Without final materials nobody expects a certificate
          { team_id: team(3), teams: members('c', 'd') },
        ],
      },
    })
    expect(await finishHackathon({ hackathonId, places })).toEqual({
      ok: true,
      data: { issued: 3, total: 3, leftOut: 1 },
    })
    expect(db.rpc.mock.calls[0]).toEqual(['finish_hackathon', { p_hackathon_id: hackathonId, p_places: places }])
    expect(track.mock.calls.map(([event, props]) => [event, props])).toEqual([
      ['certificate_issued', { kind: 'award' }],
      ['certificate_issued', { kind: 'hackathon' }],
      ['certificate_issued', { kind: 'hackathon' }],
    ])
    expect(flushTelegram).toHaveBeenCalledOnce()
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('issues and counts nothing for a second tap, and still knows the number', async () => {
    stage(finished(0, 5), { certificates: { data: [certificate('hackathon', 'a')] }, hackathon_teams: { data: [] } })
    expect(await finishHackathon({ hackathonId, places })).toEqual({
      ok: true,
      data: { issued: 0, total: 5, leftOut: 0 },
    })
    expect(track).not.toHaveBeenCalled()
  })

  it('is done although the counting afterwards fails', async () => {
    stage(finished(2, 2), { certificates: refused('no answer', '57014') })
    expect(await finishHackathon({ hackathonId, places })).toMatchObject({ ok: true, data: { issued: 2, total: 2 } })
    expect(vi.mocked(console.error).mock.calls).toEqual([[{ scope: 'hackathons.finish.count', code: '57014' }]])
  })

  it.each([
    ['other places are published already', 'finished', 'hackathons.results.final'],
    ['the work is not over yet', 'in_progress', 'errors.invalid_transition'],
  ])('tells the two refusals apart: %s', async (_name, status, key) => {
    stage(refused('invalid_transition'), { hackathons: { data: { status } } })
    expect(keyOf(await finishHackathon({ hackathonId, places }))).toBe(key)
    expect(refresh).toHaveBeenCalledOnce()
    expect(flushTelegram).not.toHaveBeenCalled()
  })

  it('shows the list again when one of the teams has no final materials', async () => {
    stage(refused('invalid_input', '22023'), { hackathons: { data: { status: 'judging' } } })
    expect(keyOf(await finishHackathon({ hackathonId, places }))).toBe('errors.invalid_input')
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('does not say that a hackathon which this person may not see exists', async () => {
    stage(refused('forbidden', '42501'), { hackathons: { data: null } })
    const hidden = await finishHackathon({ hackathonId, places })
    stage(refused('hackathon_not_found', 'P0002'), { hackathons: { data: null } })
    expect(await finishHackathon({ hackathonId, places })).toEqual(hidden)
    expect(keyOf(hidden)).toBe('errors.hackathon_not_found')
    // One that is public, of another school
    stage(refused('forbidden', '42501'), { hackathons: { data: { status: 'judging' } } })
    expect(keyOf(await finishHackathon({ hackathonId, places }))).toBe('errors.forbidden')
  })

  it('is for the staff, and asks nobody about places that cannot be', async () => {
    expect(keyOf(await finishHackathon({ hackathonId, places: { '1': team(1), '2': team(1) } }))).toBe(
      'errors.invalid_input',
    )
    viewer = { ...teacher, role: 'student', isStaff: false }
    expect(keyOf(await finishHackathon({ hackathonId, places }))).toBe('errors.forbidden')
    expect(db.rpc).not.toHaveBeenCalled()
  })
})
