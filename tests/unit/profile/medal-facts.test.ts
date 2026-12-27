// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'

// What the medals count (US-ENG-02). A teacher's client may read the whole school, so every question has to name the viewer
// or a team of theirs. The client is the real one; only the network is not.
const ME = '11111111-1111-4111-8111-111111111111'
const [ALONE, OURS] = ['aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-1111-4111-8111-111111111111']
const THEIRS = 'cccccccc-1111-4111-8111-111111111111'
const HACKATHON = 'dddddddd-1111-4111-8111-111111111111'

const counted = (n: number) => new Response(null, { status: 206, headers: { 'content-range': `*/${n}` } })
const team = (team_id: string, size: number, hackathon_id?: string) => ({
  team_id,
  teams: { team_members: [{ count: size }], hackathon_teams: hackathon_id ? { hackathon_id } : null },
})
let answers: Record<string, () => Response>
let asked: { table: string; query: string }[]
const database = createClient('http://database.test', 'k', {
  auth: { persistSession: false },
  global: {
    fetch: async (input, init) => {
      const url = new URL(input as string)
      const table = url.pathname.replace('/rest/v1/', '')
      asked.push({ table, query: `${decodeURIComponent(url.search)}${(init?.body as string | undefined) ?? ''}` })
      return answers[table]!()
    },
  },
})
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => database }))
const { getMedalFacts } = await import('@/features/profile/medal-facts')
const facts = () => getMedalFacts({ id: ME } as Viewer)
const queriesOf = (table: string) => asked.filter((one) => one.table === table).map((one) => one.query)

beforeEach(() => {
  asked = []
  answers = {
    hours_totals: () => Response.json([{ total_hours: 12.5 }]),
    initiative_signups: () => counted(4),
    certificates: () => counted(3),
    team_applications: () => counted(0),
    team_members: () => Response.json([team(ALONE, 1), team(OURS, 2, HACKATHON)]),
    works: () => counted(2),
    work_reviews: () => counted(1),
    'rpc/hackathon_submissions': () => Response.json([{ team_id: THEIRS }, { team_id: OURS }]),
  }
})

describe('getMedalFacts', () => {
  it('counts what is there; a submission of another team is not one of mine', async () => {
    expect(await facts()).toEqual({
      confirmedActions: 4,
      confirmedHours: 12.5,
      submittedWorks: 2,
      reviewedWorks: 1,
      inTeam: true,
      hackathonSubmissions: 1,
      certificates: 3,
    })
  })

  it('every question is about me or my teams, and none reads a name or a title', async () => {
    await facts()
    expect(asked).toHaveLength(8)
    for (const { table, query } of asked)
      expect(query, table).toContain(table === 'rpc/hackathon_submissions' ? HACKATHON : ME)
    expect(asked.map((one) => one.query).join()).not.toMatch(/name|title|\*/)
    expect(queriesOf('initiative_signups')[0]).toContain('confirmed_at=not.is.null')
    expect(queriesOf('certificates')[0]).toContain('status=eq.issued')
    expect(queriesOf('team_applications')[0]).toContain('status=eq.accepted')
    const mine = `(author_id.eq.${ME},team_id.in.(${ALONE},${OURS}))`
    expect(queriesOf('works')[0]).toContain(`or=${mine}`)
    expect(queriesOf('works')[0]).toContain('submitted_at=not.is.null')
    expect(queriesOf('work_reviews')[0]).toContain(`works.or=${mine}`)
    expect(queriesOf('work_reviews')[0]).toContain('decision=eq.reviewed')
  })

  it('a newcomer has nothing: no totals yet, no team, no question about hackathons', async () => {
    for (const table of ['initiative_signups', 'certificates', 'works', 'work_reviews'])
      answers[table] = () => counted(0)
    answers.hours_totals = () => Response.json([])
    answers.team_members = () => Response.json([])
    expect(await facts()).toEqual({
      confirmedActions: 0,
      confirmedHours: 0,
      submittedWorks: 0,
      reviewedWorks: 0,
      inTeam: false,
      hackathonSubmissions: 0,
      certificates: 0,
    })
    expect(queriesOf('works')[0]).toContain(`or=(author_id.eq.${ME})`)
    expect(queriesOf('rpc/hackathon_submissions')).toEqual([])
  })

  it.each([
    ['alone in a team of my own', 0, [team(ALONE, 1)], false],
    ['somebody has joined it', 0, [team(ALONE, 2)], true],
    ['accepted, and out again', 1, [], true],
    ['in none', 0, [], false],
  ])('in a team: %s', async (_, accepted, teams, inTeam) => {
    answers.team_applications = () => counted(accepted)
    answers.team_members = () => Response.json(teams)
    expect((await facts()).inTeam).toBe(inTeam)
  })

  it.each([
    'hours_totals',
    'initiative_signups',
    'certificates',
    'team_applications',
    'team_members',
    'works',
    'work_reviews',
    'rpc/hackathon_submissions',
  ])('when %s cannot be read, no medal is guessed', async (table) => {
    answers[table] = () => Response.json({ code: '42501', message: 'denied to Аружан' }, { status: 403 })
    await expect(facts()).rejects.toThrow(/^medals: \d*$/)
  })
})
