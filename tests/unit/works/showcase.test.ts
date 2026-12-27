import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseExplore } from '@/features/explore/state'
import type { Locale } from '@/i18n/locales'
import en from '../../../messages/en.json'
import kk from '../../../messages/kk.json'
import ru from '../../../messages/ru.json'
import { mockDb, refused } from '../teams/mock-db'

// What the showcase reads for a guest (P4-S17…S19): only from the functions for everybody, how many of each kind, and in
// which words. What is public at all is decided by the functions, which pgTAP covers.
const db = mockDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: 'projects' }) =>
    createTranslator({ locale, namespace, messages: { ru, kk, en }[locale] as typeof ru }),
}))
const { getPublicInitiative, getPublicWork, getShowcase } = await import('@/features/explore/queries')

const now = new Date('2026-12-15T07:00:00Z')
const school = { slug: 'binom', ru: 'Школа BINOM', kk: 'BINOM мектебі', en: null }
type Args = { p_limit: number; p_offset?: number; p_query?: string; p_type?: string }
type Lists = { works?: object[]; initiatives?: object[]; hackathons?: object[] }

const partners = [
  { slug: 'bi-group', name_ru: 'БИ Груп', name_kk: 'BI Group KZ', name_en: null, seal_path: 'bi-group/seal.png' },
  { slug: 'eco', name_ru: 'Эко', name_kk: null, name_en: 'Eco', seal_path: null },
]
/** The functions give a part of their rows, as asked; the partners come from their table. */
function publish({ works = [], initiatives = [], hackathons = [] }: Lists) {
  const lists: Record<string, object[]> = {
    showcase_works: works,
    showcase_initiatives: initiatives,
    showcase_hackathons: hackathons,
  }
  db.rpc.mockImplementation((name, args) => {
    const { p_limit, p_offset = 0 } = args as Args
    return { data: lists[name]!.slice(p_offset, p_offset + p_limit) }
  })
  db.answer.mockReturnValue({ data: partners })
}
const show = (params: Record<string, string>, locale: Locale = 'ru') => getShowcase(parseExplore(params), locale, now)
const calls = (name?: string) =>
  db.rpc.mock.calls
    .filter(([called]) => !name || called === name)
    .map(([called, args]) => ({ called, ...(args as Args) }))

const work = (n: number, change: object = {}) => ({
  id: `w-${n}`,
  type: 'project',
  title: `Работа ${n}`,
  subject: 'chemistry',
  cover_path: null,
  author_label: 'Star-9',
  reviewed_at: '2026-12-12T07:00:00Z',
  ...change,
})
/** An action `days` from now, for two hours */
const action = (days: number, change: object = {}) => ({
  id: `a${days}`,
  title: `Акция ${days}`,
  category: 'ecology',
  format: 'offline',
  status: 'published',
  starts_at: new Date(now.getTime() + days * 86_400_000).toISOString(),
  ends_at: new Date(now.getTime() + days * 86_400_000 + 7_200_000).toISOString(),
  capacity: 20 as number | null,
  registered_count: 3,
  organized_by_school: false,
  organizer_label: 'Айдос М., Завуч' as string | null,
  curator_label: 'Гульнара С.' as string | null,
  school,
  ...change,
})
const hackathon = (name: string, change: object = {}) => ({
  id: name,
  title: name,
  summary: 'Решения для города',
  status: 'registration_open',
  starts_at: '2026-12-20T05:00:00Z',
  ends_at: '2026-12-21T13:00:00Z',
  registration_closes_at: '2026-12-18T13:00:00Z',
  partner: { name: 'БИ Груп', slug: 'bi-group' } as object | null,
  teams_count: 4,
  min_team_size: 2,
  max_team_size: 5,
  results: null as object[] | null,
  ...change,
})
const times = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i))

beforeEach(() => {
  vi.resetAllMocks()
  db.queries.length = 0
})

describe('getShowcase', () => {
  const plenty = {
    works: times(100, (i) => work(i)),
    initiatives: times(100, (i) => action(i + 1)),
    hackathons: times(50, (i) => hackathon(`h${i}`)),
  }

  it('shows the first few of each kind under «Все», and whether there are more', async () => {
    publish(plenty)
    const all = await show({})
    expect(Object.values(all).map(({ items, more }) => [items.length, more])).toEqual([
      [6, true],
      [3, true],
      [3, true],
    ])
    expect(calls()).toEqual([
      { called: 'showcase_works', p_query: undefined, p_type: undefined, p_limit: 7, p_offset: 0 },
      { called: 'showcase_initiatives', p_query: undefined, p_limit: 4, p_offset: 0 },
      { called: 'showcase_hackathons', p_limit: 50 },
    ])

    publish({
      works: times(6, (i) => work(i)),
      initiatives: times(3, (i) => action(i + 1)),
      hackathons: [hackathon('h')],
    })
    expect(Object.values(await show({})).map(({ items, more }) => [items.length, more])).toEqual([
      [6, false],
      [3, false],
      [1, false],
    ])
  })

  it.each([
    { chip: 'works', kind: 'works', rpc: 'showcase_works', type: undefined },
    { chip: 'projects', kind: 'works', rpc: 'showcase_works', type: 'project' },
    { chip: 'research', kind: 'works', rpc: 'showcase_works', type: 'research' },
    { chip: 'volunteering', kind: 'initiatives', rpc: 'showcase_initiatives', type: undefined },
    { chip: 'hackathons', kind: 'hackathons', rpc: 'showcase_hackathons', type: undefined },
  ] as const)('lists 24 a page under $chip and reads nothing else', async ({ chip, kind, rpc, type }) => {
    publish(plenty)
    const { [kind]: list, ...others } = await show({ chip })
    expect([list.items.length, list.more]).toEqual([24, true])
    for (const other of Object.values(others)) expect(other).toEqual({ items: [], more: false })
    expect([...new Set(calls().map(({ called }) => called))]).toEqual([rpc])
    expect(calls()[0]!.p_type).toBe(type)

    const { [kind]: longer } = await show({ chip, page: '2' })
    expect([longer.items.length, longer.more]).toEqual([48, true])
    expect(longer.items.slice(0, 24)).toEqual(list.items)
  })

  it('searches from two characters on', async () => {
    publish({
      hackathons: [hackathon('BINOM Smart City Hack'), hackathon('Smart School'), hackathon('Eco Hack')],
    })
    const short = await show({ q: 's' })
    expect(calls().map(({ p_query }) => p_query)).toEqual([undefined, undefined, undefined])
    expect(short.hackathons.items).toHaveLength(3)

    db.rpc.mockClear()
    // The function for hackathons knows no search: every word has to be in the title.
    expect((await show({ q: 'hack SMART' })).hackathons.items.map((item) => item.title)).toEqual([
      'BINOM Smart City Hack',
    ])
    expect(calls().map(({ p_query }) => p_query)).toEqual(['hack SMART', 'hack SMART', undefined])
  })

  it.each(['showcase_works', 'showcase_initiatives', 'showcase_hackathons'])('throws when %s fails', async (name) => {
    publish({})
    const answer = db.rpc.getMockImplementation()!
    db.rpc.mockImplementation((called, args) => (called === name ? refused('timeout', '57014') : answer(called, args)))
    await expect(show({})).rejects.toThrow('57014')
  })
})

describe('the cards of the showcase', () => {
  it('lead a guest to the public page of a work', async () => {
    publish({ works: [work(1, { cover_path: 'cover-path.jpg', team_id: 'team' }), work(2, { author_label: null })] })
    const { items } = (await show({ chip: 'projects' }, 'en')).works
    expect(items).toEqual([
      {
        id: 'w-1',
        href: '/explore/works/w-1',
        type: 'project',
        title: 'Работа 1',
        subject: 'Chemistry',
        coverUrl: 'https://files.test/cover-path.jpg?token=1',
        author: 'Star-9',
        status: null,
        meta: '12 Dec',
        wanted: null,
      },
      expect.objectContaining({ id: 'w-2', author: null, coverUrl: null }),
    ])
    expect(db.queries).toEqual([])
  })

  it('show what is ahead first, the nearest on top, then what is over, the latest on top', async () => {
    const over = times(70, (i) => action(i - 80)) // from the oldest on, as the function gives them
    const done = action(-1, { status: 'completed' })
    publish({ initiatives: [action(1), action(2), ...over, done] })
    const all = await show({})
    expect(all.initiatives.items.map(({ id, over }) => [id, over])).toEqual([
      ['a1', false],
      ['a2', false],
      ['a-1', true],
    ])
    expect(all.initiatives.more).toBe(true)
    const { items, more } = (await show({ chip: 'volunteering' })).initiatives
    expect(items.slice(0, 5).map(({ id }) => id)).toEqual(['a1', 'a2', 'a-1', 'a-11', 'a-12'])
    expect([items.length, more]).toEqual([24, true])
  })

  it('do not read what is over while enough is ahead', async () => {
    publish({ initiatives: [action(1), action(2), action(3), action(-9), action(-1)] })
    expect((await show({})).initiatives.items.map(({ id }) => id)).toEqual(['a1', 'a2', 'a3'])
    expect(calls('showcase_initiatives')).toHaveLength(1)
  })

  it('describe an action in the words of the volunteering cards', async () => {
    publish({ initiatives: [action(0, { capacity: null }), action(2, { status: 'completed' })] })
    const [today, done] = (await show({ chip: 'volunteering' })).initiatives.items
    expect(today).toEqual({
      id: 'a0',
      href: '/explore/initiatives/a0',
      title: 'Акция 0',
      category: 'ecology',
      format: 'offline',
      dateLabel: 'вт, 15 дек., 12:00',
      day: '15',
      month: 'дек.',
      timeLabel: '12:00',
      isToday: true,
      hoursLabel: null,
      capacity: null,
      taken: 3,
      waitlistEnabled: false,
      organiser: { kind: 'person', name: 'Айдос М., Завуч' },
      gradeMin: null,
      gradeMax: null,
      over: false,
    })
    // Confirmed ahead of its time
    expect(done).toMatchObject({ isToday: false, over: true })
  })

  it.each([
    ['the school', { organized_by_school: true }, { kind: 'school', name: 'BINOM мектебі' }],
    ['a teacher', {}, { kind: 'person', name: 'Айдос М., Завуч' }],
    // Of an action that a student has proposed the function names only the curator.
    ['a student', { organizer_label: null }, { kind: 'student', curator: 'Гульнара С.' }],
    ['somebody unknown', { organizer_label: null, curator_label: null }, { kind: 'none' }],
  ])('name the organiser: %s', async (_name, change, organiser) => {
    publish({ initiatives: [action(1, change)] })
    expect((await show({}, 'kk')).initiatives.items[0]!.organiser).toEqual(organiser)
  })

  it('announce a hackathon with its partner in the language of the reader', async () => {
    publish({ hackathons: [hackathon('h'), hackathon('none', { partner: null, summary: null })] })
    const [card, alone] = (await show({ chip: 'hackathons' }, 'kk')).hackathons.items
    expect(card).toEqual({
      id: 'h',
      href: '/hackathons/h',
      title: 'h',
      summary: 'Решения для города',
      status: 'registration_open',
      dates: '20–21 жел.',
      teamSize: { min: 2, max: 5 },
      registrationUntil: '18 жел., 18:00',
      partners: [{ name: 'BI Group KZ', sealUrl: 'https://files.test/partner-assets/bi-group/seal.png' }],
      teams: 4,
      results: [],
    })
    expect(alone).toMatchObject({ partners: [], summary: null })
    expect(db.queries.map(({ table, filters }) => [table, filters])).toEqual([['partners', { slug: ['bi-group'] }]])
  })

  it('say until when to register before registration opens too; a partner without a Kazakh name keeps the Russian one', async () => {
    publish({ hackathons: [hackathon('h', { status: 'announced', partner: { name: 'Эко', slug: 'eco' } })] })
    expect((await show({}, 'kk')).hackathons.items[0]).toMatchObject({
      registrationUntil: '18 жел., 18:00',
      partners: [{ name: 'Эко', sealUrl: null }],
    })
  })

  it.each([
    ['begun', { status: 'in_progress' }],
    ['closed', { registration_closes_at: '2026-12-15T06:59:00Z' }],
    ['open without an end', { registration_closes_at: null }],
  ])('do not say until when to register when it has %s', async (_name, change) => {
    publish({ hackathons: [hackathon('h', change)] })
    expect((await show({})).hackathons.items[0]!.registrationUntil).toBeNull()
  })

  it('tell the places of a finished hackathon by the name of the team and nothing else', async () => {
    const results = [
      { place: 1, team: 'Qala' },
      { place: 3, team: 'EcoBot' },
    ]
    publish({ hackathons: [hackathon('h', { status: 'finished', results }), hackathon('none', { results: [] })] })
    const [finished, without] = (await show({ chip: 'hackathons' })).hackathons.items
    expect(finished!.results).toEqual([
      { rank: 1, team: 'Qala' },
      { rank: 3, team: 'EcoBot' },
    ])
    expect(without!.results).toEqual([])
  })

  it('do not call a registration open whose last moment has passed', async () => {
    const statusOf = async (change: object) => {
      publish({ hackathons: [hackathon('h', change)] })
      return (await show({ chip: 'hackathons' })).hackathons.items[0]!.status
    }
    expect(await statusOf({ status: 'registration_open' })).toBe('registration_open')
    expect(await statusOf({ status: 'registration_open', registration_closes_at: null })).toBe('registration_open')
    const over = { registration_closes_at: '2020-01-01T00:00:00+00:00' }
    expect(await statusOf({ status: 'registration_open', ...over })).toBe('announced')
    expect(await statusOf({ status: 'in_progress', ...over })).toBe('in_progress')
  })
})

describe('getPublicWork', () => {
  const stored = {
    id: 'w',
    type: 'research',
    title: 'Качество воды',
    summary: null,
    body: 'Мы взяли пробы.',
    subject: 'chemistry',
    tags: ['вода'],
    links: [{ url: 'https://github.com/x/y', label: 'Омарова' }],
    cover_path: 'cover-path.jpg',
    author_label: null as string | null,
    reviewed_at: '2026-12-12T07:00:00Z',
    defended: true,
    school,
    files: [
      {
        id: 'f',
        position: 1,
        file_name: null,
        mime_type: 'image/webp',
        size_bytes: 2_516_582,
        storage_path: 'file-path.webp',
      },
    ],
  }

  it('is one call, and has nothing that only the school may know', async () => {
    db.rpc.mockReturnValue({ data: stored })
    const found = await getPublicWork('w', 'kk')
    expect(found).toEqual({
      id: 'w',
      type: 'research',
      title: 'Качество воды',
      description: 'Мы взяли пробы.',
      subject: 'Химия',
      tags: ['вода'],
      links: [{ url: 'https://github.com/x/y', label: 'github.com', kind: 'repo' }],
      files: [
        {
          id: 'f',
          position: 1,
          name: 'Файл 1 · WebP',
          kind: 'image',
          sizeLabel: expect.stringMatching(/^2,4 .Б$/), // the Kazakh «M» of Intl is a Latin one
          thumbUrl: 'https://files.test/file-path.webp?token=1',
        },
      ],
      coverUrl: 'https://files.test/cover-path.jpg?token=1',
      author: null,
      defended: true,
      reviewedOn: '2026 ж. 12 жел.',
      school: 'BINOM мектебі',
    })
    expect(db.rpc.mock.calls).toEqual([['showcase_work', { p_work_id: 'w' }]])
    expect(db.queries).toEqual([])
    expect((await getPublicWork('w', 'en'))!.school).toBe('Школа BINOM')
  })

  it('does not exist when the function gives nothing, and throws when it fails', async () => {
    db.rpc.mockReturnValue({ data: null })
    expect(await getPublicWork('w', 'ru')).toBeNull()
    db.rpc.mockReturnValue(refused('timeout', '57014'))
    await expect(getPublicWork('w', 'ru')).rejects.toThrow('57014')
  })
})

describe('getPublicInitiative', () => {
  const detail = (change: object = {}) => ({
    ...action(4),
    summary: null,
    description: 'Возьми перчатки.',
    location: 'Парк',
    signup_deadline: null,
    hours_awarded: 2.5 as number | null,
    partners: [{ name: 'БИ Груп', slug: 'bi-group' }],
    ...change,
  })
  const read = (row: object | null, locale: Locale = 'ru') => {
    db.rpc.mockReturnValue({ data: row })
    db.answer.mockReturnValue({ data: partners.slice(0, 1) })
    return getPublicInitiative('a4', locale, now)
  }

  it('is the page of the action without anything of a participant', async () => {
    expect(await read(detail(), 'kk')).toEqual({
      id: 'a4',
      title: 'Акция 4',
      description: 'Возьми перчатки.',
      category: 'ecology',
      format: 'offline',
      status: 'published',
      state: 'open',
      mine: false,
      dateLabel: '19 желтоқсан, сенбі',
      timeLabel: '12:00–14:00',
      startsAt: '2026-12-19T07:00:00.000Z',
      endsAt: '2026-12-19T09:00:00.000Z',
      location: 'Парк',
      onlineUrl: null,
      hoursLabel: '2,5',
      capacity: 20,
      taken: 3,
      waitlistEnabled: false,
      organiser: { kind: 'person', name: 'Айдос М., Завуч' },
      curator: 'Гульнара С.',
      partners: ['BI Group KZ'],
      gradeMin: null,
      gradeMax: null,
      queue: null,
      canLeave: false,
      overlap: null,
      myHoursLabel: null,
      certificateCode: null,
      reason: null,
      school: 'BINOM мектебі',
      over: false,
    })
    expect(db.rpc.mock.calls).toEqual([['showcase_initiative', { p_initiative_id: 'a4' }]])
  })

  it.each([
    ['open', { capacity: null, registered_count: 500 }],
    ['full', { registered_count: 20 }],
    ['closed', { signup_deadline: '2026-12-15T06:00:00Z' }],
    ['past', { starts_at: '2026-12-14T05:00:00Z', ends_at: '2026-12-14T07:00:00Z' }],
    ['past', { status: 'completed' }],
  ])('is %s for a visitor: %o', async (state, change) => {
    expect(await read(detail(change))).toMatchObject({ state, over: state === 'past' })
  })

  it('leaves out what the action does not have', async () => {
    const bare = detail({ hours_awarded: null, partners: [], curator_label: null, description: null, location: null })
    expect(await read(bare)).toMatchObject({
      hoursLabel: null,
      partners: [],
      // The teacher who organises it is the one to ask.
      curator: 'Айдос М., Завуч',
      description: null,
      location: null,
    })
    expect(db.queries).toEqual([])
  })

  it('has at least its one line when nobody wrote more', async () => {
    const line = 'Читаем сказки по видеосвязи.'
    expect(await read(detail({ description: null, summary: line }))).toMatchObject({ description: line })
    expect(await read(detail({ summary: line }))).toMatchObject({ description: 'Возьми перчатки.' })
  })

  it('does not exist when the function gives nothing, and throws when a question fails', async () => {
    expect(await read(null)).toBeNull()
    db.rpc.mockReturnValue(refused('timeout', '57014'))
    await expect(getPublicInitiative('a4', 'ru', now)).rejects.toThrow('57014')
    db.rpc.mockReturnValue({ data: detail() })
    db.answer.mockReturnValue(refused('timeout', '57014'))
    await expect(getPublicInitiative('a4', 'ru', now)).rejects.toThrow('57014')
  })
})
