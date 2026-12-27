// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/export/portfolio/route'
import { getOwnDetail, getOwnPortfolio } from '@/features/committee/own-portfolio'
import { callOf, mockDb, type Asked } from './mock-db'
import { FORMULA, SECRETS, student as viewer, wordsIn } from './people'
import { readPdf, testFonts } from './read-pdf'
import { readXlsx, unzip } from './read-xlsx'

const world = vi.hoisted(() => ({ db: null as unknown, locale: 'ru' }))
vi.mock('@/lib/auth/viewer', () => ({ getViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => world.db }))
vi.mock('@/features/analytics/track', () => ({ track: async () => undefined }))
vi.mock('next-intl/server', () => ({
  getLocale: async () => world.locale,
  getTranslations: async ({ locale, namespace }: { locale: 'ru' | 'kk' | 'en'; namespace?: string }) =>
    wordsIn(locale, namespace).t,
}))
vi.mock('@/lib/pdf/fonts', async (original) => ({
  ...(await original<typeof import('@/lib/pdf/fonts')>()),
  readPdfFonts: async () => testFonts,
}))

/** A row of `works`, with everything that a mistake in the question could bring along */
const work = (id: string, over: object = {}) => ({
  id,
  type: 'project',
  title: `Работа ${id}`,
  summary: null,
  subject: 'physics',
  tags: [],
  visibility: 'school',
  reviewed_at: '2026-12-10T10:00:00Z',
  defended_at: null,
  author_id: viewer.id,
  team_id: null,
  teams: null,
  last_grade: 4711,
  work_reviews: [
    {
      decision: 'reviewed',
      created_at: '2026-12-01T00:00:00Z',
      profiles: { display_name: 'Первый учитель' },
      grade: 4711,
    },
    {
      decision: 'reviewed',
      created_at: '2026-12-10T00:00:00Z',
      profiles: { display_name: 'Гульнара С.' },
      comment: 'СЕКРЕТНЫЙ ОТЗЫВ',
    },
    { decision: 'needs_changes', created_at: '2026-12-11T00:00:00Z', profiles: { display_name: 'Третий учитель' } },
  ],
  ...over,
})
const team = (...ids: string[]) => ({ team_id: 'team-1', teams: { team_members: ids.map((user_id) => ({ user_id })) } })

const WORKS = [
  work('mine', { type: 'research', title: FORMULA }),
  work('private', { visibility: 'private' }),
  work('ours', { author_id: 'mate', ...team('mate', viewer.id) }),
  // The staff of a school read these as well; a student never gets them, but the answer is not trusted.
  work('foreign', { author_id: 'mate', ...team('mate', 'other') }),
]
const booking = (id: string | null, hours: number, over: object = {}) => ({
  hours,
  created_at: '2026-12-15T05:00:00Z',
  initiative_id: id,
  initiatives: id && { title: `Акция ${id}`, starts_at: '2026-12-14T04:00:00Z', ends_at: '2026-12-14T07:00:00Z' },
  note: 'СЕКРЕТНЫЙ ОТЗЫВ',
  ...over,
})
const LEDGER = [
  booking('1', 2.3),
  booking('1', 0.4),
  booking('2', 4, {
    // Booked in September for an action of May: the school year before
    created_at: '2026-09-02T05:00:00Z',
    initiatives: { title: 'Акция 2', starts_at: '2026-05-10T04:00:00Z', ends_at: '2026-05-10T07:00:00Z' },
  }),
  booking('3', 5),
  booking('3', -5),
  // An action I can no longer read
  booking('4', 1.5, { initiatives: null }),
]
/** What the two functions answer: my own work with its marks and names, a public one of somebody else without either */
function stored(id: string, mine: boolean) {
  if (id === 'held') return null
  const file = (position: number, name: string, mime_type: string) => ({
    id: `file-${position}`,
    position,
    file_name: mine ? name : null,
    mime_type,
    size_bytes: 2048,
    storage_path: `works/${id}/${position}`,
  })
  return {
    ...work(id),
    ...(mine && { last_grade: 4711, reviews: [{ grade: 4711, comment: 'СЕКРЕТНЫЙ ОТЗЫВ' }] }),
    body: null,
    links: [{ url: `https://youtu.be/${id}` }],
    cover_path: null,
    author_label: 'Аружан С.',
    defended: false,
    files: [file(1, 'Фото.png', 'image/png'), file(2, 'Отчёт.pdf', 'application/pdf')],
  }
}
const given = (over: Record<string, unknown> = {}) => {
  const rows: Record<string, unknown> = {
    profiles: {
      id: viewer.id,
      display_name: 'Аружан С.',
      grade: 9,
      avatar_preset: null,
      bio: 'Биология',
      skills: [],
      interests: [],
      schools: { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: null },
      profile_private: { full_name: 'Сейткали Аружан Ерланқызы', email: 'secret@example.test', phone: '+77019998877' },
    },
    hours_ledger: LEDGER,
    works: WORKS,
    certificates: [
      {
        code: 'QDM-EJ85-K3MH',
        kind: 'volunteer_hours',
        title: 'Акция 1',
        issued_at: '2026-12-16T05:00:00Z',
        hours: 2.7,
      },
    ],
    ...over,
  }
  const db = mockDb(({ from, args }) => {
    if (from === 'initiative_signups') return { count: 7 }
    if (from === 'rpc:get_work' || from === 'rpc:showcase_work')
      return { data: stored((args as { p_work_id: string }).p_work_id, from === 'rpc:get_work') }
    if (!(from in rows)) throw new Error(`nobody may ask ${from}`)
    return { data: rows[from] }
  })
  world.db = db.client
  return db
}
const columns = (asked: Asked) => String(callOf(asked, 'select')![0])

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-27T05:00:00Z'), toFake: ['Date'] })
  world.locale = 'ru'
})
afterEach(() => vi.useRealTimers())

describe('what I read about myself', () => {
  it('is mine, asks for no mark and no contact, and is no view of my profile', async () => {
    const db = given()
    await getOwnPortfolio(viewer, 'ru')
    const tables = db.asked.filter(({ from }) => !from.startsWith('rpc:'))
    expect(tables.map(({ from }) => from).toSorted()).toEqual([
      'certificates',
      'hours_ledger',
      'initiative_signups',
      'profiles',
      'works',
    ])
    expect(new Set(db.names().filter((from) => from.startsWith('rpc:')))).toEqual(new Set(['rpc:get_work']))
    for (const one of tables)
      expect(columns(one)).not.toMatch(/\*|grade_|last_grade|comment|email|phone|birth|guardian/)
    const works = db.asked.find(({ from }) => from === 'works')!
    expect(columns(works)).not.toMatch(/\bgrade\b/)
    expect(works.calls).toEqual(
      expect.arrayContaining([
        ['eq', 'status', 'reviewed'],
        ['eq', 'is_hidden', false],
      ]),
    )
    const certificates = db.asked.find(({ from }) => from === 'certificates')!
    expect(certificates.calls).toEqual(
      expect.arrayContaining([
        ['eq', 'recipient_id', viewer.id],
        ['eq', 'status', 'issued'],
      ]),
    )
  })

  it('counts hours by action with their corrections, the school year from 1 September', async () => {
    given()
    const { schoolYear, detail } = await getOwnDetail(viewer)
    expect([schoolYear, detail.hours_total, detail.events_confirmed]).toEqual([4.2, 8.2, 7])
    expect(detail.hours_by_initiative).toEqual([
      { title: 'Акция 1', ends_at: '2026-12-14T07:00:00Z', hours: 2.7 },
      { title: 'Акция 2', ends_at: '2026-05-10T07:00:00Z', hours: 4 },
      { title: null, ends_at: null, hours: 1.5 },
    ])
  })
})

describe('«Как меня видит комиссия»', () => {
  it('shows what a committee would see: not the works that only the staff may read', async () => {
    given()
    const mine = await getOwnPortfolio(viewer, 'ru')
    expect(mine.fullName).toBe('Сейткали Аружан Ерланқызы')
    expect(mine.research.map(({ id }) => id)).toEqual(['mine'])
    expect(mine.projects.map(({ id }) => id)).toEqual(['ours'])
    // The last teacher who accepted it, not the last one who wrote something
    expect(mine.projects[0]!.reviewer).toBe('Гульнара С.')
    for (const secret of SECRETS) expect(JSON.stringify(mine)).not.toContain(secret)
  })

  it('opens my files under their names, and those of a teammate as everybody sees them', async () => {
    const mates = (id: string, visibility: string) =>
      work(id, { author_id: 'mate', ...team('mate', viewer.id), visibility })
    const db = given({
      works: [work('mine'), mates('school', 'school'), mates('public', 'public'), mates('held', 'public')],
    })
    const { projects } = await getOwnPortfolio(viewer, 'ru')
    const names = projects.map((one) => [one.id, one.files?.map(({ position, name }) => `${position} ${name}`) ?? null])
    expect(names).toEqual([
      ['mine', ['1 Фото.png', '2 Отчёт.pdf']],
      ['school', null],
      ['public', ['1 Файл 1 · PNG', '2 Файл 2 · PDF']],
      ['held', null],
    ])
    // A committee opens the links of a public work only, and that is what I see here
    expect(projects.map(({ links }) => (links === 'school' ? links : links.map(({ url }) => url)))).toEqual([
      'school',
      [],
      ['https://youtu.be/public'],
      [],
    ])
    expect(db.asked.filter(({ from }) => from.startsWith('rpc:')).map(({ from, args }) => [from, args])).toEqual([
      ['rpc:get_work', { p_work_id: 'mine' }],
      ['rpc:showcase_work', { p_work_id: 'public' }],
      ['rpc:showcase_work', { p_work_id: 'held' }],
    ])
    // The address of a picture holds its path, and nothing else of it is told.
    const { files } = projects[0]!
    expect(files!.map(({ thumbUrl }) => thumbUrl !== null)).toEqual([true, false])
    expect(files!.flatMap((one) => Object.keys(one))).not.toContain('storage_path')
  })
})

describe('the file I take along', () => {
  const ask = async (format: 'pdf' | 'xlsx') => {
    const response = await GET(new Request(`https://example.test/api/export/portfolio?format=${format}`), undefined)
    expect(response.status).toBe(200)
    return new Uint8Array(await response.arrayBuffer())
  }

  it('holds every reviewed work of mine, also one that only my teachers see', async () => {
    given()
    const bytes = await ask('xlsx')
    const [hours, works, certificates] = readXlsx(bytes)
    expect(hours!.rows.slice(1).map((row) => row.filter((cell) => cell !== null))).toEqual([
      ['В этом учебном году: 4,2 ч'],
      ['Всего: 8,2 ч'],
      ['Акция 1', expect.any(Number), 2.7],
      ['Акция 2', expect.any(Number), 4],
      ['—', 1.5],
    ])
    expect(works!.rows.slice(1).map(([title, type]) => [title, type])).toEqual([
      [FORMULA, 'Ресерч'],
      ['Работа private', 'Проект'],
      ['Работа ours', 'Проект'],
    ])
    expect([hours, works, certificates].map((sheet) => sheet!.formulas)).toEqual([0, 0, 0])
    const everything = [...unzip(bytes).values()].join('\n')
    for (const secret of [...SECRETS, viewer.id, 'team-1', 'Гульнара']) expect(everything).not.toContain(secret)
  })

  it.skipIf(!testFonts)('is a PDF in my language, without a watermark', async () => {
    given()
    world.locale = 'kk'
    const pdf = await readPdf(await ask('pdf'))
    for (const line of [
      'Сейткали Аружан Ерланқызы',
      '9-сынып · BINOM мектебі',
      'Осы оқу жылында: 4,2 сағ · Барлығы: 8,2 сағ',
      'Работа private',
      'Тексеру: http://localhost:3000/verify/QDM-EJ85-K3MH',
    ])
      expect(pdf.pagesWith(line), line).toEqual([0])
    expect(pdf.pagesWith('Жүктелді', { part: true })).toEqual([])
    for (const secret of [...SECRETS, 'Гульнара']) expect(pdf.pagesWith(secret, { part: true }), secret).toEqual([])
  })
})
