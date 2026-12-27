import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StudentsPage } from '@/features/committee/types'
import { mockDb, refused, type Answer, type Query } from '../teams/mock-db'

// The Server Actions of the committee (P5 §5.6): the star and the note are written once and only on my own list, the search
// answers only a live seat, and nothing here renders the page of a student again.
const student = '10000000-0000-4000-a000-000000000005'
const committee = { id: '10000000-0000-4000-a000-000000000013', role: 'committee', isCommittee: true }
let viewer: object = committee

const db = mockDb()
const upserts: unknown[] = []
const client = {
  ...db.client,
  from: (table: string) => {
    const chain = db.client.from(table)
    return Object.assign(chain, {
      upsert: (values: unknown, options: unknown) => {
        upserts.push(options)
        return chain.insert(values)
      },
    })
  },
}
const refresh = vi.fn()
const countStudents = vi.fn<(query: unknown) => Promise<{ n: number; more: boolean }>>()
const readStudents = vi.fn<(query: unknown, offset: number, locale: string) => Promise<StudentsPage>>()

vi.mock('next/cache', () => ({ refresh, revalidatePath: refresh, revalidateTag: refresh, updateTag: refresh }))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'kk' }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => client }))
vi.mock('@/features/committee/queries', () => ({ countStudents, readStudents }))

const a = await import('@/features/committee/actions')

const database = (answers: Record<string, Answer | ((query: Query) => Answer)>) =>
  db.answer.mockImplementation((query) => {
    const found = answers[`${query.table} ${query.op}`]
    return typeof found === 'function' ? found(query) : found
  })
const errorOf = (result: unknown) => (result as { error?: { key: string; field?: string } }).error

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db.queries.length = 0
  upserts.length = 0
  viewer = committee
})

describe('toggleShortlist', () => {
  it('puts a student on my list; whose list it is, the database says', async () => {
    expect(await a.toggleShortlist({ studentId: student, on: true })).toEqual({ ok: true, data: { on: true } })
    expect(db.writes()).toMatchObject([{ table: 'shortlists', op: 'insert', values: { student_id: student } }])
    expect(db.writes()[0]!.values).toEqual({ student_id: student })
    // A second star is the same star: nothing is written over the note of the first one
    expect(upserts).toEqual([{ onConflict: 'owner_id,student_id', ignoreDuplicates: true }])
  })

  it('a note comes along when a star is put back as it was; an empty one is none', async () => {
    await a.toggleShortlist({ studentId: student, on: true, note: 'Грант' })
    await a.toggleShortlist({ studentId: student, on: true, note: '' })
    expect(db.writes().map(({ values }) => values)).toEqual([
      { student_id: student, note: 'Грант' },
      { student_id: student },
    ])
    const long = { studentId: student, on: true, note: 'я'.repeat(201) }
    expect(await a.toggleShortlist(long)).toMatchObject({ ok: false })
    expect(db.writes()).toHaveLength(2)
  })

  it('hands over the note that goes with the star', async () => {
    database({ 'shortlists delete': { data: [{ note: 'Грант' }] } })
    expect(await a.toggleShortlist({ studentId: student, on: false })).toEqual({
      ok: true,
      data: { on: false, note: 'Грант' },
    })
    database({ 'shortlists delete': { data: [{ note: null }] } })
    expect(await a.toggleShortlist({ studentId: student, on: false })).toEqual({ ok: true, data: { on: false } })
  })

  it('takes the student off again, also when nobody is there any more', async () => {
    database({ 'shortlists delete': { data: [] } })
    for (let tap = 0; tap < 2; tap += 1)
      expect(await a.toggleShortlist({ studentId: student, on: false })).toEqual({ ok: true, data: { on: false } })
    expect(db.writes().map(({ op, filters }) => [op, filters])).toEqual(
      Array(2).fill(['delete', { owner_id: committee.id, student_id: student }]),
    )
  })

  it('never renders the page again: a refresh of a portfolio would be one more view for the student', async () => {
    await a.toggleShortlist({ studentId: student, on: true })
    await a.toggleShortlist({ studentId: student, on: false })
    database({ 'shortlists insert': refused('new row violates row-level security policy', '42501') })
    await a.toggleShortlist({ studentId: student, on: true })
    expect(refresh).not.toHaveBeenCalled()
  })

  it('says that a profile was closed in the meantime, and nothing about any other failure', async () => {
    database({ 'shortlists insert': refused('new row violates row-level security policy', '42501') })
    expect(errorOf(await a.toggleShortlist({ studentId: student, on: true }))).toEqual({
      key: 'errors.student_not_found',
    })
    database({ 'shortlists insert': refused('connection of «Аружан» lost', '08006') })
    expect(errorOf(await a.toggleShortlist({ studentId: student, on: true }))).toEqual({ key: 'errors.generic' })
    expect(console.error).toHaveBeenCalledExactlyOnceWith({ scope: 'committee.shortlist', code: '08006' })
  })
})

describe('saveShortlistNote', () => {
  it('keeps what is typed without the spaces around it; an empty note is no note', async () => {
    database({ 'shortlists update': { data: [{ id: 'row' }] } })
    expect(await a.saveShortlistNote({ studentId: student, note: '  Грант  ' })).toEqual({
      ok: true,
      data: { note: 'Грант' },
    })
    expect(await a.saveShortlistNote({ studentId: student, note: ' \n ' })).toEqual({ ok: true, data: { note: null } })
    expect(db.writes()).toMatchObject([
      { op: 'update', values: { note: 'Грант' }, filters: { owner_id: committee.id, student_id: student } },
      { op: 'update', values: { note: null } },
    ])
    // Back while it is saving may lead to a portfolio: see the star
    expect(refresh).not.toHaveBeenCalled()
  })

  it('takes 200 characters and not one more', async () => {
    database({ 'shortlists update': { data: [{ id: 'row' }] } })
    expect(await a.saveShortlistNote({ studentId: student, note: 'я'.repeat(200) })).toMatchObject({ ok: true })
    expect(errorOf(await a.saveShortlistNote({ studentId: student, note: 'я'.repeat(201) }))).toMatchObject({
      field: 'note',
    })
    expect(db.writes()).toHaveLength(1)
  })

  it('for somebody who has left the list says so', async () => {
    database({ 'shortlists update': { data: [] } })
    expect(errorOf(await a.saveShortlistNote({ studentId: student, note: 'Поздно' }))).toEqual({
      key: 'errors.student_not_found',
    })
  })
})

describe('the calls of the search', () => {
  const page: StudentsPage = { items: [], offset: 20, next: null }

  it('go on where the list has ended, with the page before once more, in the language of the reader', async () => {
    readStudents.mockResolvedValue(page)
    expect(await a.loadMoreStudents({ query: { q: 'python' }, offset: 20 })).toEqual({ ok: true, data: page })
    expect(readStudents).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ q: 'python' }), 20, 'kk', 20)
  })

  it('count for filters that are not applied yet', async () => {
    countStudents.mockResolvedValue({ n: 50, more: true })
    expect(await a.countCommitteeResults({ query: { q: '', hours: 25 } })).toEqual({
      ok: true,
      data: { n: 50, more: true },
    })
    expect(countStudents).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ hours: 25 }))
  })

  it.each([-1, 1.5, '20; drop', null])('refuse the offset %s', async (offset) => {
    expect(errorOf(await a.loadMoreStudents({ query: { q: '' }, offset }))).toMatchObject({ field: 'offset' })
    expect(readStudents).not.toHaveBeenCalled()
  })
})

describe('somebody without a live seat', () => {
  it.each([
    { name: 'a seat that was revoked', who: { id: committee.id, role: 'committee', isCommittee: false } },
    { name: 'a student', who: { id: student, role: 'student', isCommittee: false } },
    { name: 'the admin', who: { id: 'admin', role: 'admin', isCommittee: false, isAdmin: true } },
  ])('gets nothing: $name', async ({ who }) => {
    viewer = who
    const answers = await Promise.all([
      a.toggleShortlist({ studentId: student, on: true }),
      a.saveShortlistNote({ studentId: student, note: 'x' }),
      a.loadMoreStudents({ query: { q: '' }, offset: 0 }),
      a.countCommitteeResults({ query: { q: '' } }),
    ])
    expect(answers.map(errorOf)).toEqual(Array(4).fill({ key: 'errors.forbidden' }))
    expect([db.queries, readStudents.mock.calls, countStudents.mock.calls]).toEqual([[], [], []])
  })

  it('and input that no screen sends reaches nothing', async () => {
    for (const input of [undefined, null, 'x', {}, { studentId: 'aru', on: true, note: 'x' }])
      for (const action of [a.toggleShortlist, a.saveShortlistNote])
        expect(errorOf(await action(input))).toMatchObject({ key: 'errors.invalid_input' })
    expect(db.queries).toEqual([])
  })
})
