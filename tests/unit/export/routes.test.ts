// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as participantsRoute } from '@/app/api/export/initiatives/[id]/participants/route'
import { GET as portfolioRoute } from '@/app/api/export/portfolio/route'
import { GET as shortlistRoute } from '@/app/api/export/shortlist/route'
import { GET as studentRoute } from '@/app/api/export/students/[id]/route'
import type { Viewer } from '@/lib/auth/viewer'
import { PdfFontsMissing } from '@/lib/pdf/fonts'
import { callOf, mockDb, refused, type Answer, type Asked } from './mock-db'
import {
  admin,
  committee,
  detailOf,
  FORMULA,
  schoolAdmin,
  SECRETS,
  student,
  teacher,
  viewerWith,
  wordsIn,
} from './people'
import { readPdf, testFonts } from './read-pdf'
import { readXlsx, unzip } from './read-xlsx'

const world = vi.hoisted(() => ({
  viewer: null as unknown,
  db: null as unknown,
  locale: 'ru',
  track: vi.fn(),
  readPdfFonts: vi.fn(),
}))
vi.mock('@/lib/auth/viewer', () => ({ getViewer: async () => world.viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => world.db }))
vi.mock('@/features/analytics/track', () => ({ track: world.track }))
vi.mock('next-intl/server', () => ({
  getLocale: async () => world.locale,
  getTranslations: async ({ locale }: { locale: 'ru' | 'kk' | 'en' }) => wordsIn(locale).t,
}))
vi.mock('@/lib/pdf/fonts', async (original) => ({
  ...(await original<typeof import('@/lib/pdf/fonts')>()),
  readPdfFonts: world.readPdfFonts,
}))

const ID = '20000000-0000-4000-a000-000000000003'
const at = (id = ID) => ({ params: Promise.resolve({ id }) })
const ask = (query: string) => new Request(`https://example.test/api/export${query}`)
const routes = {
  portfolio: (query = '?format=xlsx') => portfolioRoute(ask(query), undefined),
  student: (query = '?format=pdf', id = ID) => studentRoute(ask(query), at(id)),
  shortlist: (query = '?format=csv') => shortlistRoute(ask(query), undefined),
  participants: (query = '?format=csv', id = ID) => participantsRoute(ask(query), at(id)),
}
type Name = keyof typeof routes
const ALL = Object.keys(routes) as Name[]

const as = (viewer: Viewer | null) => void (world.viewer = viewer)
function given(answer: (asked: Asked) => Answer | Promise<Answer>) {
  const db = mockDb(answer)
  world.db = db.client
  return db
}
const nothing = () => given(({ from }) => Promise.reject(new Error(`nobody may read ${from} here`)))
const refusal = async (response: Response) => [response.status, await response.json()]
const no = (status: number, key: string) => [status, { error: `errors.${key}` }]
const bytesOf = async (response: Response) => {
  expect(response.status, response.ok ? '' : await response.clone().text()).toBe(200)
  return new Uint8Array(await response.arrayBuffer())
}
const textOf = async (response: Response) => Buffer.from(await bytesOf(response)).toString('utf8')

const log = vi.spyOn(console, 'error')
beforeEach(() => {
  vi.clearAllMocks()
  log.mockImplementation(() => {})
  world.locale = 'ru'
  world.readPdfFonts.mockResolvedValue(testFonts)
  nothing()
})
afterEach(() => vi.useRealTimers())

describe('who may ask', () => {
  it.each(ALL)('%s: nobody without an account', async (route) => {
    as(null)
    expect(await refusal(await routes[route]())).toEqual(no(401, 'not_authenticated'))
  })

  const waiting = viewerWith({ role: 'teacher', teacherStatus: 'pending' })
  const revoked = viewerWith({ role: 'committee', committeeSeatRevoked: true, institution: 'Demo University' })
  const coordinator = { ...student, liveGrants: [{ scope: 'initiative' as const, id: ID, expiresAt: null }] }
  it.each<[Name, string, Viewer]>([
    ['portfolio', 'a teacher', teacher],
    ['portfolio', 'a committee', committee],
    ['portfolio', 'the admin', admin],
    ['student', 'a student', student],
    ['student', 'a teacher', teacher],
    ['student', 'a committee without its seat', revoked],
    ['shortlist', 'a student', student],
    ['shortlist', 'the admin', admin],
    ['shortlist', 'a committee without its seat', revoked],
    ['participants', 'a student', student],
    ['participants', 'a coordinator', coordinator],
    ['participants', 'a teacher the school has not confirmed', waiting],
    ['participants', 'a committee', committee],
  ])('%s: not %s, and nothing is read', async (route, _who, viewer) => {
    as(viewer)
    const response = await routes[route]()
    expect(await refusal(response)).toEqual(no(403, 'forbidden'))
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(world.track).not.toHaveBeenCalled()
  })

  it.each<[Name, Viewer, string, string?]>([
    ['portfolio', student, '?format=csv'],
    ['portfolio', student, ''],
    ['student', committee, '?format=xlsx'],
    ['student', committee, '?format=pdf', 'nope'],
    ['shortlist', committee, '?format=pdf'],
    ['participants', teacher, '?format=pdf'],
    ['participants', teacher, '?format=csv', `${ID},id.neq.1`],
  ])('%s: a wrong question is a 400, and nothing is read', async (route, viewer, query, id) => {
    as(viewer)
    expect(await refusal(await routes[route](query, id))).toEqual(no(400, 'invalid_input'))
  })
})

it('says nothing of what broke, neither to the reader nor in the log', async () => {
  as(committee)
  given(() => Promise.reject(new TypeError('Сейткали Аружан is not iterable')))
  expect(await refusal(await routes.shortlist())).toEqual(no(500, 'generic'))
  expect(log.mock.calls).toEqual([
    [{ scope: 'export.shortlist', code: 'TypeError', at: expect.stringMatching(/^at /) }],
  ])
})

describe('one student, for a committee', () => {
  const detail = (answer: Answer = { data: detailOf() }) =>
    given(({ from }) =>
      from === 'rpc:committee_student_detail' ? answer : { error: { code: '42501', message: from } },
    )

  it('is not opened when there is no font to draw with', async () => {
    as(committee)
    const db = detail()
    world.readPdfFonts.mockRejectedValue(new PdfFontsMissing('ENOENT'))
    expect(await refusal(await routes.student())).toEqual(no(503, 'pdf_unavailable'))
    expect(db.asked).toEqual([])
    expect(log.mock.calls).toEqual([[{ scope: 'export.pdf', code: 'fonts_missing' }]])
  })

  it.each([
    ['student_not_found', 'P0002', 404],
    ['rate_limited', 'PT429', 429],
    ['forbidden', '42501', 403],
  ])('%s', async (message, code, status) => {
    as(committee)
    detail(refused(message, code))
    expect(await refusal(await routes.student())).toEqual(no(status, message))
    expect(world.track).not.toHaveBeenCalled()
  })

  it.skipIf(!testFonts)('is opened once for one file, which says on every page who has it', async () => {
    as(committee)
    const works = Array.from({ length: 40 }, () => detailOf().works).flat()
    const db = detail({ data: detailOf({ works }) })
    const response = await routes.student()
    const pdf = await readPdf(await bytesOf(response))
    expect(db.asked).toEqual([{ from: 'rpc:committee_student_detail', args: { p_student_id: ID }, calls: [] }])
    expect(pdf.pages.length).toBeGreaterThan(2)
    expect(pdf.pagesWith('Выгружено: Demo University', { part: true })).toEqual(pdf.pages.map((_, i) => i))
    expect(pdf.pagesWith('Сейткали Аружан Ерланқызы')).toContain(0)
    for (const secret of [...SECRETS, 'Гульнара', 'Пробы воды'])
      expect(pdf.pagesWith(secret, { part: true }), secret).toEqual([])
    expect(pdf.links).toEqual([
      'http://localhost:3000/verify/QDM-EJ85-K3MH',
      'http://localhost:3000/verify/QDM-QHZ0-ANWD',
    ])
    expect(response.headers.get('Content-Disposition')).toMatch(
      /^attachment; filename="qadam-portfolio-[\d-]{10}\.pdf"/,
    )
    expect(world.track.mock.calls).toEqual([
      [
        'export_created',
        { format: 'pdf', scope: 'portfolio' },
        { userId: 'viewer-1', role: 'committee', schoolId: null, grade: null, locale: 'ru', userAgent: null },
      ],
    ])
  })

  it.skipIf(!testFonts)('names the product for the admin, also for one who had a seat before', async () => {
    as({ ...admin, institution: 'Demo University', committeeSeatRevoked: true })
    detail()
    const pdf = await readPdf(await bytesOf(await routes.student()))
    expect(pdf.pagesWith('Выгружено: Qadam', { part: true })).toEqual([0])
  })
})

describe('a shortlist', () => {
  const listed = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      student_id: `student-${i}`,
      note: i ? `Заметка ${i}` : '=2+2 Грант; срочно',
    }))
  /** The database gives at most what was asked for */
  const shortlist = (n: number, open: (id: string) => Answer | Promise<Answer>) =>
    given((asked) =>
      asked.from === 'shortlists'
        ? { data: listed(n).slice(0, callOf(asked, 'limit')?.[0] as number) }
        : open((asked.args as { p_student_id: string }).p_student_id),
    )
  const named = (id: string) => ({ data: detailOf({ full_name: `Ученик ${id}`, id }) })

  it('opens fifty students at most, five at a time, in the order of the page, each with its note', async () => {
    as(committee)
    let [now, most] = [0, 0]
    const db = shortlist(70, async (id) => {
      most = Math.max(most, ++now)
      await new Promise((done) => setTimeout(done, 1))
      now--
      return named(id)
    })
    const rows = (await textOf(await routes.shortlist())).trim().split('\r\n')
    expect(most).toBe(5)
    expect(rows.slice(2).map((row) => [row.split(',')[0], row.split(',').at(-1)])).toEqual(
      listed(50)
        .slice(1)
        .map(({ student_id, note }) => [`Ученик ${student_id}`, note]),
    )
    const [list, ...opened] = db.asked
    expect(new Set(opened.map(({ args }) => (args as { p_student_id: string }).p_student_id)).size).toBe(50)
    expect(opened).toHaveLength(50)
    expect(list!.calls).toEqual([
      ['select', 'student_id, note, profiles!shortlists_student_id_fkey!inner(id)'],
      ['eq', 'owner_id', 'viewer-1'],
      ['order', 'created_at', { ascending: false }],
      ['order', 'id'],
      ['limit', 50],
    ])
    expect(world.track).toHaveBeenCalledExactlyOnceWith(
      'export_created',
      { format: 'csv', scope: 'shortlist' },
      expect.anything(),
    )
  })

  it('leaves out who has closed the profile meanwhile, and keeps each note with its student', async () => {
    as(committee)
    const all = [
      { student_id: 'a', note: 'первый' },
      { student_id: 'b', note: 'ушёл' },
      { student_id: 'c', note: 'третий' },
    ]
    given(({ from, args }) => {
      if (from === 'shortlists') return { data: all }
      const { p_student_id: id } = args as { p_student_id: string }
      return id === 'b' ? refused('student_not_found', 'P0002') : named(id)
    })
    const rows = (await textOf(await routes.shortlist())).trim().split('\r\n').slice(1)
    expect(rows.map((row) => [row.split(',')[0], row.split(',').at(-1)])).toEqual([
      ['Ученик a', 'первый'],
      ['Ученик c', 'третий'],
    ])
  })

  it('stops at the limit of the hour, and there is no half of a file', async () => {
    as(committee)
    const db = shortlist(20, (id) => (id === 'student-7' ? refused('rate_limited', 'PT429') : named(id)))
    expect(await refusal(await routes.shortlist())).toEqual(no(429, 'rate_limited'))
    expect(db.asked).toHaveLength(1 + 10)
    expect(world.track).not.toHaveBeenCalled()
  })

  it.each(['csv', 'xlsx'])(
    'has no mark, no contact and no id in the %s, and a formula stays a text',
    async (format) => {
      as(committee)
      shortlist(1, () => ({ data: detailOf({ full_name: FORMULA }) }))
      const bytes = await bytesOf(await routes.shortlist(`?format=${format}`))
      const everything = format === 'csv' ? Buffer.from(bytes).toString() : [...unzip(bytes).values()].join('\n')
      for (const secret of [...SECRETS, 'student-0']) expect(everything).not.toContain(secret)
      const note = '=2+2 Грант; срочно'
      if (format === 'csv') {
        const [, row] = everything.split('\r\n')
        expect(row).toBe(
          `"'=HYPERLINK(""https://evil.test"",""Открыть"")",9,Школа BINOM,12.5,2,"QDM-EJ85-K3MH, QDM-QHZ0-ANWD","'${note}"`,
        )
      } else {
        const [sheet] = readXlsx(bytes)
        expect(sheet).toMatchObject({
          name: 'Шортлист',
          formulas: 0,
          rows: [expect.anything(), [FORMULA, 9, 'Школа BINOM', 12.5, 2, 'QDM-EJ85-K3MH, QDM-QHZ0-ANWD', note]],
        })
      }
    },
  )
})

describe('the people of an action', () => {
  const action = { school_id: 'school-1', created_by: 'author-1', approved_by: 'viewer-1', hours_awarded: 3 }
  const signup = (n: number) => ({
    id: `signup-${n}`,
    status: 'attended',
    attended_at: '2026-12-14T05:05:00Z',
    attendance_method: 'qr',
    confirmed_at: '2026-12-15T05:05:00Z',
    user_id: 'id-of-the-student',
    note: 'СЕКРЕТНЫЙ ОТЗЫВ',
    profiles: {
      id: 'id-of-the-student',
      display_name: 'Ученик У.',
      grade: 8,
      profile_private: {
        full_name: `Ученик ${String(n).padStart(4, '0')}`,
        email: 'secret@example.test',
        phone: '+77019998877',
        guardian_contact: 'mother@example.test',
      },
    },
  })
  /** As PostgREST answers: at most a thousand rows, from the first one asked for */
  const people = (n: number, over: object = {}) =>
    given((asked) => {
      if (asked.from === 'initiatives') return { data: { ...action, ...over } }
      const [from, to] = callOf(asked, 'range') as [number, number]
      const rows = Array.from({ length: Math.max(0, Math.min(to + 1, n) - from) }, (_, i) => from + i)
      return {
        data: rows.map((i) =>
          asked.from === 'initiative_signups' ? signup(i) : { signup_id: `signup-${i}`, hours: i === 1 ? 1.5 : null },
        ),
      }
    })

  it.each<[string, Viewer, object, number]>([
    ['who approved it', teacher, {}, 200],
    ['who created it', teacher, { created_by: 'viewer-1', approved_by: null }, 200],
    ['the head of the school', schoolAdmin, { created_by: 'someone', approved_by: null }, 200],
    ['the admin', admin, { created_by: 'someone', approved_by: null }, 200],
    ['another teacher of the school', teacher, { approved_by: 'someone' }, 403],
    ['who created it and has moved to another school', teacher, { school_id: 'school-2', created_by: 'viewer-1' }, 403],
    ['the head of another school', schoolAdmin, { school_id: 'school-2' }, 403],
  ])('are for %s', async (_who, viewer, over, status) => {
    as(viewer)
    const db = people(1, over)
    const response = await routes.participants()
    expect(response.status).toBe(status)
    if (status === 200) return
    expect(await response.json()).toEqual({ error: 'errors.forbidden' })
    expect(db.names()).toEqual(['initiatives'])
  })

  it('are of an action that exists', async () => {
    as(teacher)
    given(() => ({ data: null }))
    expect(await refusal(await routes.participants())).toEqual(no(404, 'initiative_not_found'))
  })

  it('come a thousand at a time, and five thousand at most', async () => {
    as(teacher)
    const db = people(7000)
    const rows = (await textOf(await routes.participants())).trim().split('\r\n')
    expect(rows).toHaveLength(1 + 5000)
    const pages = (from: string) => db.asked.filter((one) => one.from === from).map((one) => callOf(one, 'range'))
    const five = [0, 1000, 2000, 3000, 4000].map((from) => [from, from + 999])
    expect(pages('initiative_signups')).toEqual(five)
    expect(pages('rpc:signup_details')).toEqual(five)
  })

  it('come without those who have left the list, and have their own hours', async () => {
    as(teacher)
    const db = people(2)
    expect(await textOf(await routes.participants())).toBe(
      '\uFEFFФИО,Класс,Статус,Отметка,Часы\r\n' +
        'Ученик 0000,8,Участие подтверждено,"14 дек. 2026 г., 10:05, по QR",3\r\n' +
        'Ученик 0001,8,Участие подтверждено,"14 дек. 2026 г., 10:05, по QR",1.5',
    )
    const list = db.asked.find(({ from }) => from === 'initiative_signups')!
    expect(callOf(list, 'neq')).toEqual(['status', 'cancelled'])
    expect(callOf(list, 'eq')).toEqual(['initiative_id', ID])
    expect(callOf(list, 'select')![0]).not.toMatch(/\*|email|phone|birth|guardian|user_id,|last_grade/)
  })

  it.each(['csv', 'xlsx'])('leave no contact and no id in the %s', async (format) => {
    as(schoolAdmin)
    people(3)
    const bytes = await bytesOf(await routes.participants(`?format=${format}`))
    const everything = format === 'csv' ? Buffer.from(bytes).toString() : [...unzip(bytes).values()].join('\n')
    for (const secret of [...SECRETS, 'signup-', ID, 'viewer-1']) expect(everything).not.toContain(secret)
    expect(everything).toContain('Ученик 0002')
  })
})
