import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'

// What the volunteering queries ask for and put together; RLS and the functions are covered by pgTAP.
type Row = Record<string, unknown>
type Asked = { table: string; columns: string; order: string[]; range?: [number, number] }
const me = '22222222-2222-4222-8222-222222222222'
const id = '11111111-1111-4111-8111-111111111111'

const asked: Asked[] = []
let answer: (query: Asked) => Row[]
const rpc = vi.fn<(name: string, args: unknown) => unknown>()
const from = (table: string) => {
  const query: Asked = { table, columns: '', order: [] }
  const rows = () => {
    asked.push(query)
    const all = answer(query)
    return query.range ? all.slice(query.range[0], query.range[1] + 1) : all
  }
  const chain: Record<string, unknown> = {
    select: (columns: string) => {
      query.columns = columns.replace(/\s+/g, ' ')
      return chain
    },
    order: (column: string) => {
      query.order.push(column)
      return chain
    },
    range: (first: number, last: number) => {
      query.range = [first, last]
      return chain
    },
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    then: (done: (v: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(done),
  }
  for (const filter of ['eq', 'neq', 'not', 'in', 'or', 'is', 'limit']) chain[filter] = () => chain
  return chain
}
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from,
    rpc: async (name: string, args: unknown) => ({ data: rpc(name, args), error: null }),
  }),
}))
const q = await import('@/features/volunteer/queries')

const base = { id: me, schoolId: 's-1', isAdmin: false, isSchoolAdmin: false, liveGrants: [], grade: 9 }
const teacher = { ...base, role: 'teacher', isStaff: true, isStudentMember: false } as unknown as Viewer
const student = { ...base, role: 'student', isStaff: false, isStudentMember: true } as unknown as Viewer

beforeEach(() => {
  asked.length = 0
  answer = () => []
  rpc.mockReset()
})

describe('getSchoolStudents', () => {
  const names = (n: number) => Array.from({ length: n }, (_, i) => `s-${i}`)

  it('offers the staff every student, also those after the first thousand', async () => {
    const people = names(2300)
    answer = () =>
      people.map((user_id) => ({
        user_id,
        first_name: 'Дана',
        last_name: user_id,
        profiles: { display_name: '', grade: 9 },
      }))
    const found = await q.getSchoolStudents(teacher, 'ru')
    expect(found.map((s) => s.id)).toEqual(people)
    expect(found.at(-1)!.name).toBe('Дана s-2299')
    expect(asked).toHaveLength(3)
    // Namesakes stand in the same order on every page
    expect(asked[0]!.order).toEqual(['last_name', 'first_name', 'user_id'])
  })

  it('and a coordinator, who sees display names', async () => {
    const coordinator = { ...student, liveGrants: [{ scope: 'initiative', id }] } as unknown as Viewer
    answer = () => names(1000).map((id) => ({ id, display_name: `Дана ${id}`, grade: null }))
    expect(await q.getSchoolStudents(coordinator, 'ru')).toHaveLength(1000)
    expect(asked.map((a) => a.range)).toEqual([
      [0, 999],
      [1000, 1999],
    ])
    expect(asked[0]!.order).toEqual(['display_name', 'id'])
    expect(await q.getSchoolStudents(student, 'ru')).toEqual([])
  })
})

const action = {
  id,
  school_id: 's-1',
  title: 'Уборка',
  description: 'Возьми перчатки.',
  category: 'ecology',
  format: 'offline',
  status: 'completed',
  starts_at: '2026-12-10T05:00:00Z',
  ends_at: '2026-12-10T08:00:00Z',
  updated_at: '2026-12-01T05:00:00.123456+00:00',
  location: 'Парк',
  off_campus: true,
  adult_on_site: false,
  hours_awarded: 3,
  capacity: 20,
  registered_count: 1,
  waitlist_count: 0,
  grade_min: null,
  grade_max: null,
  visibility: 'school',
  partner_ids: [],
  proposed_by_student: true,
  created_by: 'somebody',
  schools: null,
}
const now = new Date('2026-12-12T05:00:00Z')

it('takes my booked hours from the function that may give them out', async () => {
  answer = ({ table }) =>
    table === 'initiatives'
      ? [action]
      : table === 'initiative_signups'
        ? [{ id: 'mine', status: 'attended', confirmed_at: '2026-12-11T05:00:00Z' }]
        : []
  rpc.mockImplementation((name) =>
    name === 'signup_details'
      ? [
          { signup_id: 'other', hours: 9 },
          { signup_id: 'mine', hours: 2.5 },
        ]
      : null,
  )
  const detail = await q.getInitiativeDetail(id, student, 'ru', now)
  expect(detail).toMatchObject({ state: 'confirmed', myHoursLabel: '2,5' })
  expect(rpc).toHaveBeenCalledWith('signup_details', { p_initiative_id: id })
  // The columns have left the table grant: naming one would fail the whole page
  expect(asked.find((a) => a.table === 'initiative_signups')!.columns).toBe('id, status, confirmed_at')
})

it('knows whose action it is: nobody reports their own (P4-S20)', async () => {
  const mine = async (created_by: string) => {
    answer = ({ table }) => (table === 'initiatives' ? [{ ...action, created_by }] : [])
    return (await q.getInitiativeDetail(id, student, 'ru', now))!.mine
  }
  expect(await mine(me)).toBe(true)
  expect(await mine('somebody')).toBe(false)
})

describe('getProposal', () => {
  const proposal = (over: Row = {}) => {
    answer = ({ table }) => (table === 'initiatives' ? [{ ...action, status: 'pending_approval', ...over }] : [])
  }

  it('has what will be published and the version it stands for', async () => {
    proposal({ format: 'hybrid' })
    rpc.mockReturnValue('https://meet.test/room')
    const found = await q.getProposal(id, teacher, 'ru', new Date('2026-12-01T05:00:00Z'))
    expect(found).toMatchObject({
      version: action.updated_at,
      onlineUrl: 'https://meet.test/room',
      timeLabel: '10:00–13:00',
      durationHours: 3,
      needsAdult: true,
      offCampus: true,
      passed: false,
    })
    expect(asked[0]!.columns).not.toMatch(/created_by|online_url|organizer_label/)
    expect(await q.getProposal(id, teacher, 'ru', now)).toMatchObject({ passed: true })
  })

  it('is for the staff, and only for what waits or is with its student', async () => {
    proposal()
    expect(await q.getProposal(id, student, 'ru')).toBeNull()
    for (const [over, shown] of [
      [{ status: 'draft' }, true],
      [{ status: 'draft', proposed_by_student: false }, false],
      [{ status: 'published' }, false],
    ] as const) {
      proposal(over)
      expect((await q.getProposal(id, teacher, 'ru')) !== null).toBe(shown)
    }
  })
})

describe('getInitiativeForm', () => {
  const zavuch = { ...teacher, isSchoolAdmin: true } as Viewer
  const opens = async (viewer: Viewer, over: Row) => {
    answer = ({ table }) => (table === 'initiatives' ? [{ ...action, school_id: 's-1', created_by: 'x', ...over }] : [])
    const found = async (purpose: 'edit' | 'repeat') => (await q.getInitiativeForm(id, viewer, purpose)) !== null
    return [await found('edit'), await found('repeat')]
  }

  it('leaves the draft of a student to the student', async () => {
    const theirs = { status: 'draft', proposed_by_student: true, created_by: me }
    expect(await opens(student, theirs)).toEqual([true, false])
    expect(await opens(zavuch, { ...theirs, created_by: 'x' })).toEqual([false, false])
    expect(await opens(teacher, { ...theirs, created_by: 'x', status: 'pending_approval' })).toEqual([true, true])
    expect(await opens(zavuch, { status: 'draft', proposed_by_student: false })).toEqual([true, true])
    expect(await opens(teacher, { status: 'draft', proposed_by_student: false })).toEqual([false, true])
  })
})

it('knows when nobody can sign up any more: the deadline, else the start', async () => {
  const closed = async (over: Row) => {
    answer = () => [{ ...action, status: 'published', ...over }]
    return (await q.getTeacherInitiatives(teacher, 'ru', 50, new Date('2026-12-09T05:00:00Z'))).mine[0]!.signupClosed
  }
  expect(await closed({})).toBe(false)
  expect(await closed({ signup_deadline: '2026-12-08T05:00:00Z' })).toBe(true)
  expect(await closed({ starts_at: '2026-12-09T04:59:00Z' })).toBe(true)
})

it('cuts «Прошедшие» where it was asked to and says how many there are', async () => {
  answer = () => Array.from({ length: 70 }, (_, i) => ({ ...action, id: `i-${i}` }))
  const { past, pastTotal, mine } = await q.getTeacherInitiatives(teacher, 'ru', 50, now)
  expect([past.length, pastTotal, mine.length]).toEqual([50, 70, 0])
})
