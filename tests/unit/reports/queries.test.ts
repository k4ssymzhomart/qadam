import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { refused, restDb, type Reply } from '../reviews/rest-db'

// The school's queue of complaints (P5-S8): one row per thing, how many and why, and never by whom. That only the school_admin
// can read other people's reports is the matter of RLS (pgTAP).
const db = restDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({ getTranslations: vi.fn() }))
const { countReported, getReportQueue } = await import('@/features/reports/queries')

const id = (n: number) => `50000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const deputy = { id: id(900), role: 'school_admin', schoolId: 'binom', isStaff: true, isSchoolAdmin: true } as Viewer
const report = (target_type: string, n: number, reason: string, day: number, details: string | null = null) => ({
  target_type,
  target_id: id(n),
  reason,
  details,
  created_at: `2026-12-${day}T05:00:00.123456+00:00`,
})
const queue = (reports: object[], items: Record<string, Reply> = {}) => {
  db.answers({ reports: { rows: reports }, ...items })
  return getReportQueue(deputy, 'ru')
}

beforeEach(() => {
  vi.resetAllMocks()
  db.calls.length = 0
})

describe('getReportQueue', () => {
  it('one row per thing: reasons with their numbers, the newest words, and since when it waits', async () => {
    const groups = await queue(
      [
        report('work', 1, 'plagiarism', 10, 'Это из сети'),
        report('team', 1, 'bullying', 11), // another thing with the same id
        report('work', 1, 'personal_data', 12, 'Виден телефон'),
        report('work', 1, 'plagiarism', 13, '  '),
      ],
      {
        works: { rows: [{ id: id(1), title: 'Умная теплица', public_hold: true, is_hidden: false }] },
        teams: { rows: [{ id: id(1), name: 'Smart Astana' }] },
      },
    )
    expect(groups).toEqual([
      {
        target: { type: 'work', id: id(1) },
        title: 'Умная теплица',
        // What hurts somebody comes first, however many there are of the rest
        reasons: [
          { reason: 'personal_data', count: 1 },
          { reason: 'plagiarism', count: 2 },
        ],
        latest: 'Виден телефон',
        date: '13 дек.',
        seen: '2026-12-13T05:00:00.123456+00:00',
        since: '2026-12-10T05:00:00.123456+00:00',
        hold: 'public',
        href: `/teacher/reviews/${id(1)}`,
      },
      {
        target: { type: 'team', id: id(1) },
        title: 'Smart Astana',
        reasons: [{ reason: 'bullying', count: 1 }],
        latest: null,
        date: '11 дек.',
        seen: '2026-12-11T05:00:00.123456+00:00',
        since: '2026-12-11T05:00:00.123456+00:00',
        hold: null,
        href: null,
      },
    ])
  })

  it('quotes one paragraph of 300 characters, whatever has been sent past the sheet', async () => {
    const [work, team] = await queue([
      report('work', 1, 'other', 10, ` Стр. 4:${'\n'.repeat(200)}чужое фото\u202E `),
      report('team', 1, 'spam', 11, '😀'.repeat(400)),
    ])
    expect(work!.latest).toBe('Стр. 4: чужое фото')
    expect(team!.latest).toBe(`${'😀'.repeat(300)}…`)
  })

  it('says how far a work is out of sight in the words of the database', async () => {
    const works = (rows: object[]) => ({ works: { rows } })
    const all = await queue(
      [1, 2, 3, 4].map((n) => report('work', n, 'spam', 10)),
      works([
        { id: id(1), title: 'А', public_hold: true, is_hidden: true, hidden_reason: 'reports' },
        { id: id(2), title: 'Б', public_hold: true, is_hidden: false, hidden_reason: null },
        { id: id(3), title: 'В', public_hold: false, is_hidden: false, hidden_reason: null },
        // Reported once more from a page that was still open
        { id: id(4), title: 'Г', public_hold: true, is_hidden: true, hidden_reason: 'moderation' },
      ]),
    )
    expect(all.map(({ hold }) => hold)).toEqual(['school', 'public', null, 'moderation'])
  })

  it('every kind of thing has its name and the page that staff have for it', async () => {
    const all = await queue(
      [
        report('initiative', 1, 'spam', 10),
        report('hackathon', 2, 'spam', 10),
        report('team', 3, 'spam', 10),
        report('profile', 4, 'bullying', 10),
        report('work', 5, 'spam', 10),
      ],
      {
        initiatives: { rows: [{ id: id(1), title: 'Сбор макулатуры' }] },
        hackathons: { rows: [{ id: id(2), title: 'Smart City Hack' }] },
        teams: { rows: [{ id: id(3), name: 'Smart Astana' }] },
        profiles: { rows: [{ id: id(4), display_name: 'Тимур К.' }] },
        works: { rows: [{ id: id(5), title: 'Умная теплица', public_hold: true, is_hidden: false }] },
      },
    )
    expect(all.map(({ title, href }) => [title, href])).toEqual([
      ['Сбор макулатуры', `/teacher/initiatives/${id(1)}`],
      ['Smart City Hack', `/hackathons/${id(2)}`],
      ['Smart Astana', null],
      ['Тимур К.', null],
      ['Умная теплица', `/teacher/reviews/${id(5)}`],
    ])
  })

  it('something that was deleted or taken back is still there to be closed', async () => {
    const [gone] = await queue([report('work', 1, 'spam', 10)])
    expect(gone).toMatchObject({ target: { type: 'work', id: id(1) }, title: null, href: null, hold: null })
    expect(db.to('works')[0]!.query).toMatchObject({ status: 'neq.draft' })
  })

  it('asks for the open ones of the school, page after page, and for no name of a reporter', async () => {
    db.answers({
      reports: ({ query }) => ({
        rows: Array.from({ length: query.offset === '0' ? 1000 : 1 }, () => report('work', 1, 'spam', 10)),
      }),
    })
    expect((await getReportQueue(deputy, 'ru'))[0]!.reasons).toEqual([{ reason: 'spam', count: 1001 }])
    expect(db.to('reports')).toHaveLength(2)
    expect(db.to('reports')[0]!.query).toMatchObject({
      select: 'target_type,target_id,reason,details,created_at',
      school_id: 'eq.binom',
      status: 'eq.open',
      order: 'created_at.asc,id.asc',
    })
  })

  it('looks many things up in parts: an address has an end', async () => {
    const works = Array.from({ length: 250 }, (_, n) => n)
    db.answers({
      reports: { rows: works.map((n) => report('work', n, 'spam', 10)) },
      works: ({ query }) => ({
        rows: query
          .id!.slice(4, -1)
          .split(',')
          .map((one) => ({ id: one, title: `Работа ${one}` })),
      }),
    })
    const all = await getReportQueue(deputy, 'ru')
    expect(all.every(({ title, target }) => title === `Работа ${target.id}`)).toBe(true)
    expect(db.to('works')).toHaveLength(3)
  })

  it.each([
    ['a teacher', { ...deputy, role: 'teacher', isSchoolAdmin: false }],
    ['a student', { ...deputy, role: 'student', isStaff: false, isSchoolAdmin: false }],
    ['the admin, who has no school', { ...deputy, role: 'admin', schoolId: null, isSchoolAdmin: false }],
  ])('is empty for %s, and nothing is asked', async (_name, viewer) => {
    expect(await getReportQueue(viewer as Viewer, 'ru')).toEqual([])
    expect(db.calls).toEqual([])
  })

  it('a list that did not come is an error and not an empty queue', async () => {
    await expect(queue([report('work', 1, 'spam', 10)], { works: refused('boom', 'XX000') })).rejects.toThrow(
      'reports.works: XX000',
    )
  })
})

describe('countReported: the number on «Жалобы»', () => {
  it('counts the things of the queue and not the reports, and asks for no words', async () => {
    db.answers({
      reports: ({ query }) => ({
        rows:
          query.offset === '0'
            ? Array.from({ length: 1000 }, () => report('work', 1, 'spam', 10))
            : [report('work', 2, 'spam', 10), report('team', 2, 'bullying', 10), report('team', 2, 'spam', 11)],
      }),
    })
    expect(await countReported(deputy)).toBe(3)
    expect(db.to('reports')[0]!.query).toMatchObject({
      select: 'target_type,target_id',
      school_id: 'eq.binom',
      status: 'eq.open',
      order: 'id.asc',
    })
  })

  it('is nothing for a teacher, and nothing is asked', async () => {
    expect(await countReported({ ...deputy, role: 'teacher', isSchoolAdmin: false } as Viewer)).toBe(0)
    expect(db.calls).toEqual([])
  })
})
