import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HackathonStatus } from '@/features/hackathons/types'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb, type Answer, type Query } from '../teams/mock-db'

// What the hackathon screens read (P4 §6): who sees which part, and what the form may still change.
const db = mockDb()
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => db.client }))
const { getHackathonCards, getHackathonForm, getHackathonPage, getTeacherHackathons, lockedFields } =
  await import('@/features/hackathons/queries')

const school = 'school'
const who = (change: object) =>
  ({ id: 'me', schoolId: school, isStudentMember: false, isStaff: false, isAdmin: false, ...change }) as Viewer
const student = who({ role: 'student', isStudentMember: true })
const unconfirmed = who({ role: 'student' })
const teacher = who({ id: 'teacher', isStaff: true })
const admin = who({ id: 'admin', schoolId: null, isAdmin: true })
const visitor = who({ schoolId: 'another', isStudentMember: true })
const now = new Date('2026-12-15T07:00:00Z')

const database = (answers: Record<string, Answer | ((query: Query) => Answer)>) =>
  db.answer.mockImplementation((query) => {
    const found = answers[query.table]
    return typeof found === 'function' ? found(query) : found
  })
const partner = (id: string, seal_path: string | null = null) => ({
  id,
  name_ru: `${id} ru`,
  name_kk: `${id} kk`,
  name_en: null,
  seal_path,
})

beforeEach(() => {
  vi.resetAllMocks()
  db.queries.length = 0
})

const row = {
  id: 'h',
  school_id: school,
  title: 'BINOM Hack',
  summary: null,
  description: 'Правила',
  status: 'registration_open' as HackathonStatus,
  starts_at: '2026-12-20T05:00:00+00:00',
  ends_at: '2026-12-21T13:00:00+00:00',
  registration_opens_at: null,
  registration_closes_at: '2026-12-18T13:00:00+00:00',
  submission_deadline: '2026-12-21T11:00:00+00:00' as string | null,
  min_team_size: 2,
  max_team_size: 4,
  max_teams: null,
  partners: null as object | null,
}

describe('the lists', () => {
  const card = (id: string, status: HackathonStatus, starts_at: string, change: object = {}) => ({
    ...row,
    id,
    status,
    starts_at: `${starts_at}T05:00:00+00:00`,
    ends_at: `${starts_at}T13:00:00+00:00`,
    hackathon_teams: [{ id: 1 }, { id: 2 }],
    ...change,
  })

  it('puts what one can still join first, the nearest on top, and what is over last', async () => {
    database({
      hackathons: {
        data: [
          card('announced', 'announced', '2026-12-22'),
          card('old', 'finished', '2026-10-01'),
          card('running', 'in_progress', '2026-12-14'),
          card('later', 'registration_open', '2026-12-25'),
          card('judged', 'judging', '2026-12-01'),
          card('soon', 'registration_open', '2026-12-20'),
        ],
      },
    })
    expect((await getHackathonCards(student, 'ru', now)).map((c) => c.id)).toEqual([
      'soon',
      'later',
      'running',
      'announced',
      'judged',
      'old',
    ])
  })

  it('writes the facts of a card in the language of the reader', async () => {
    database({
      hackathons: { data: [{ ...row, partners: partner('BI', 'bi/seal.png'), hackathon_teams: [{ id: 1 }] }] },
    })
    const [seen] = await getHackathonCards(student, 'kk', now)
    expect(seen).toEqual({
      id: 'h',
      href: '/hackathons/h',
      title: 'BINOM Hack',
      summary: null,
      status: 'registration_open',
      dates: expect.stringMatching(/20.*21/),
      teamSize: { min: 2, max: 4 },
      registrationUntil: expect.stringMatching(/^18 .+, 18:00$/),
      partners: [{ name: 'BI kk', sealUrl: 'https://files.test/partner-assets/bi/seal.png' }],
      teams: 1,
    })
    expect((await getHackathonCards(student, 'ru', now))[0]).toMatchObject({
      dates: '20–21 дек.',
      registrationUntil: '18 дек., 18:00',
    })
  })

  it('says until when to register only while that is ahead', async () => {
    const until = async (change: object, at = now) => {
      database({ hackathons: { data: [{ ...row, hackathon_teams: [], ...change }] } })
      return (await getHackathonCards(student, 'ru', at))[0]!.registrationUntil
    }
    expect(await until({ status: 'announced' })).toBe('18 дек., 18:00')
    expect(await until({}, new Date('2026-12-18T13:00:00Z'))).toBeNull()
    expect(await until({ status: 'in_progress' })).toBeNull()
    expect(await until({ registration_closes_at: null })).toBeNull()
  })

  // The organisers too: they would send a class to register, or not notice that the date has to be moved
  it.each([
    ['students', () => getHackathonCards(student, 'ru', now)],
    ['teachers', () => getTeacherHackathons(teacher, 'ru', now)],
  ])('shows %s «Скоро» while the window of an open registration is still ahead, or over', async (_, list) => {
    const status = async (change: object) => {
      database({ hackathons: { data: [{ ...row, hackathon_teams: [], ...change }] } })
      return (await list())[0]!.status
    }
    expect(await status({})).toBe('registration_open')
    expect(await status({ registration_opens_at: '2026-12-16T05:00:00Z' })).toBe('announced')
    expect(await status({ registration_closes_at: '2026-12-14T05:00:00Z' })).toBe('announced')
    expect(await status({ status: 'judging', registration_closes_at: '2026-12-14T05:00:00Z' })).toBe('judging')
  })

  it('does not say «0 teams» to somebody who cannot see them', async () => {
    database({ hackathons: { data: [{ ...row, hackathon_teams: [] }] } })
    const teams = async (viewer: Viewer) => (await getHackathonCards(viewer, 'ru', now))[0]!.teams
    expect(await teams(student)).toBe(0)
    expect(await teams(admin)).toBe(0)
    expect(await teams(visitor)).toBeNull()
    expect(await teams(unconfirmed)).toBeNull()
  })

  it('gives teachers the hackathons of their own school', async () => {
    database({ hackathons: { data: [card('h', 'registration_open', '2026-12-20')] } })
    expect(await getTeacherHackathons(teacher, 'ru', now)).toEqual([
      {
        id: 'h',
        href: '/hackathons/h',
        title: 'BINOM Hack',
        status: 'registration_open',
        dates: '20 дек.',
        teams: 2,
      },
    ])
    expect(db.queries[0]!.filters).toEqual({ school_id: school })
    db.queries.length = 0
    expect(await getTeacherHackathons(student, 'ru')).toEqual([])
    expect(db.queries).toEqual([])
  })
})

describe('getHackathonPage', () => {
  const profile = (display_name: string, school_verified_at: string | null = '2026-09-01T07:00:00Z') => ({
    display_name,
    avatar_preset: null,
    grade: 10,
    school_verified_at,
  })
  const mate = (user_id: string, joined: string, change: object = {}) => ({
    user_id,
    is_lead: false,
    joined_at: `2026-12-0${joined}T07:00:00Z`,
    profiles: profile(user_id),
    ...change,
  })
  const team = (id: string, change: object = {}) => ({
    id,
    name: `Команда ${id}`,
    owner_id: 'me',
    hackathon_teams: null,
    team_members: [mate('anna', '3'), mate('me', '1', { is_lead: true })],
    ...change,
  })
  const place = (id: string, teams = team(id)) => ({
    team_id: id,
    rank: null,
    registered_at: '2026-12-11T07:00:00Z',
    teams,
  })
  const sent = (team_id: string, submitted_at: string, work_id: string | null = 'w') => ({
    team_id,
    work_id,
    submitted_at,
  })
  /** `handedIn`: what `hackathon_submissions` tells this reader */
  const page = async (
    viewer: Viewer,
    {
      hackathon = {},
      teams = [] as object[],
      places = [] as object[],
      certificates = 0,
      handedIn = { data: [] } as Answer,
      showcase = { data: [] } as Answer,
      work = null as object | null,
    } = {},
    at = now,
  ) => {
    database({
      hackathons: { data: { ...row, schools: { school_partners: [] }, ...hackathon } },
      hackathon_teams: { data: places },
      teams: { data: teams },
      certificates: { count: certificates },
    })
    const answers: Record<string, Answer> = {
      hackathon_submissions: handedIn,
      showcase_hackathons: showcase,
      get_work: { data: work },
    }
    db.rpc.mockImplementation((name) => answers[name])
    return (await getHackathonPage(viewer, 'h', 'ru', at))!
  }
  const mine = () => team('a', { hackathon_teams: { hackathon_id: 'h' } })

  it('offers registration to a lead whose team fits', async () => {
    const seen = await page(student, {
      teams: [
        team('big', { team_members: ['1', '2', '3', '4', '5'].map((id) => mate(id, id)) }),
        team('a'),
        team('led by another', { owner_id: 'x', team_members: [mate('me', '2'), mate('x', '1', { is_lead: true })] }),
        team('elsewhere', { hackathon_teams: { hackathon_id: 'other' } }),
      ],
      places: [{ team_id: 'x', rank: null, teams: { name: 'X' } }],
    })
    expect(seen).toMatchObject({ state: 'register', myTeam: null, teams: 1, organiser: null, results: [] })
    const people = (...names: string[]) => names.map((name) => ({ name, avatar: null }))
    expect(seen.ledTeams).toEqual([
      { id: 'big', name: 'Команда big', members: people('1', '2', '3', '4', '5'), size: 5, fits: false },
      { id: 'a', name: 'Команда a', members: people('me', 'anna'), size: 2, fits: true },
    ])
  })

  it('counts only whom the school confirms, as the database does at the registration', async () => {
    const gone = mate('gone', '2', { profiles: null }) // mates cannot read an account that the school has removed
    const of = (...team_members: object[]) => page(student, { teams: [team('a', { team_members })] })
    const two = await of(mate('me', '1'), gone)
    expect(two).toMatchObject({ state: 'sizeHint', ledTeams: [{ size: 1, fits: false }] })
    const five = await of(...['1', '3', '4', '5'].map((day) => mate(day, day)), gone) // the maximum is 4
    expect(five).toMatchObject({ state: 'register', ledTeams: [{ size: 4, fits: true }] })

    // Still in the team until its lead takes them out: shown, without a name
    const members = [
      { name: 'me', avatar: null },
      { name: null, avatar: null },
    ]
    expect(two.ledTeams[0]!.members).toEqual(members)
    const registered = team('a', {
      team_members: [mate('me', '1'), gone],
      hackathon_teams: { hackathon_id: 'h' },
    })
    expect((await page(student, { teams: [registered] })).myTeam!.members).toEqual(members)
  })

  it('counts for the organisers only whom the school confirms, and names nobody else', async () => {
    // They could still read the profile
    const removed = mate('anna', '3', { profiles: profile('anna', null) })
    const places = [place('a'), place('b', team('b', { team_members: [mate('me', '1'), removed] }))]
    for (const viewer of [teacher, admin]) {
      const { teams } = (await page(viewer, { places })).organiser!
      expect(teams.map(({ size, belowMin }) => [size, belowMin])).toEqual([
        [2, false],
        [1, true],
      ])
      expect(teams[1]!.members).toEqual([
        { name: 'me', grade: '10 класс' },
        { name: null, grade: null },
      ])
    }
  })

  it('follows the team from the registration to the certificate', async () => {
    expect(await page(student, { teams: [mine()] })).toMatchObject({
      state: 'registered',
      ledTeams: [],
      timeLeft: null,
      myTeam: { id: 'a', isLead: true, submittedAt: null },
    })
    const during = new Date('2026-12-20T08:00:00Z')
    const running = { status: 'in_progress' }
    expect(await page(student, { hackathon: running, teams: [mine()] }, during)).toMatchObject({
      state: 'upload',
      submitUntil: '21 дек., 16:00',
      timeLeft: { days: 1, hours: 3, minutes: 0 },
      registrationUntil: null,
    })
    // Without a deadline of their own the materials are taken until the end.
    expect(
      await page(student, { hackathon: { ...running, submission_deadline: null }, teams: [mine()] }, during),
    ).toMatchObject({ submitUntil: '21 дек., 18:00', timeLeft: { days: 1, hours: 5, minutes: 0 } })
    const handedIn = { data: [sent('a', '2026-12-20T12:42:00Z')] }
    expect(await page(student, { hackathon: running, teams: [mine()], handedIn }, during)).toMatchObject({
      state: 'submitted',
      myTeam: { submittedAt: '20 дек., 17:42' },
    })
    // The author has deleted the account and the work with it: the team has handed in all the same.
    const gone = { data: [sent('a', '2026-12-20T12:42:00Z', null)] }
    expect(await page(student, { hackathon: running, teams: [mine()], handedIn: gone }, during)).toMatchObject({
      state: 'submitted',
    })

    const over = { status: 'finished' }
    const places = [
      { team_id: '2', rank: 2, teams: { name: 'Вторые' } },
      { team_id: '3', rank: null, teams: { name: 'Без места' } },
      { team_id: 'a', rank: 1, teams: { name: 'Первые' } },
    ]
    expect(await page(student, { hackathon: over, teams: [mine()], places, certificates: 1 })).toMatchObject({
      state: 'certificate',
      results: [
        { rank: 1, team: 'Первые' },
        { rank: 2, team: 'Вторые' },
      ],
    })
    expect(await page(student, { hackathon: over, places })).toMatchObject({ state: 'results' })
    // Ranks stay secret until the hackathon is finished.
    expect((await page(student, { hackathon: { status: 'judging' }, places })).results).toEqual([])
  })

  it('does not take «not known» for «nothing handed in»', async () => {
    const handedIn = { error: { code: '57014', message: 'canceling statement due to statement timeout' } }
    await expect(page(student, { teams: [mine()], handedIn })).rejects.toThrow('hackathons.submissions: 57014')
  })

  it('shows the announcement to the owner of a registered team whom the school has removed', async () => {
    // The team is still theirs to see, but what it has handed in is not told to them any more.
    const running = { hackathon: { status: 'in_progress' }, teams: [mine()] }
    expect(await page(unconfirmed, running)).toMatchObject({ state: 'readOnly', myTeam: null, ownSchool: true })
    // From then on the confirmation opens nothing here
    const late = await page(unconfirmed, running, new Date('2026-12-21T11:00:01Z'))
    expect(late).toMatchObject({ state: 'submissionClosed', myTeam: null })
  })

  it('gives an unconfirmed student the places as the showcase has them: the teams themselves are hidden', async () => {
    const results = [
      { place: 1, team: 'Первые' },
      { place: 2, team: 'Вторые' },
    ]
    const over = { hackathon: { status: 'finished' }, showcase: { data: [{ id: 'h', teams_count: 7, results }] } }
    const places = [
      { rank: 1, team: 'Первые' },
      { rank: 2, team: 'Вторые' },
    ]
    expect(await page(unconfirmed, over)).toMatchObject({ state: 'results', teams: 7, results: places })
    // The owner of a team still reads that one
    const own = { teams: [mine()], places: [{ team_id: 'a', rank: 2, teams: { name: 'Вторые' } }] }
    expect(await page(unconfirmed, { ...over, ...own })).toMatchObject({ state: 'results', results: places })
    // The showcase names nobody before the end
    const judged = {
      hackathon: { status: 'judging' },
      showcase: { data: [{ id: 'h', teams_count: 7, results: null }] },
    }
    expect(await page(unconfirmed, judged)).toMatchObject({ state: 'judging', results: [] })
  })

  it('does not take «not known» for «no places»', async () => {
    const showcase = { error: { code: '57014', message: 'canceling statement due to statement timeout' } }
    const over = { hackathon: { status: 'finished' }, showcase }
    await expect(page(unconfirmed, over)).rejects.toThrow('hackathons.showcase: 57014')
  })

  it('says from when to register while that is ahead, whatever the status is', async () => {
    const ahead = { registration_opens_at: '2026-12-16T05:00:00Z' }
    expect(await page(student, { hackathon: ahead, teams: [team('a')] })).toMatchObject({
      state: 'soon',
      status: 'registration_open',
      shownStatus: 'announced',
      registrationFrom: '16 дек., 10:00',
      registrationUntil: '18 дек., 18:00',
    })
    expect(await page(student, { hackathon: { ...ahead, status: 'announced' } })).toMatchObject({
      state: 'soon',
      registrationFrom: '16 дек., 10:00',
    })
    expect(await page(student, { teams: [team('a')] })).toMatchObject({
      shownStatus: 'registration_open',
      registrationFrom: null,
    })
    expect(await page(student, { hackathon: { ...ahead, status: 'in_progress' } })).toMatchObject({
      registrationFrom: null,
    })
  })

  it('shows the organisers the same pill as everybody; their next step goes by what they have opened', async () => {
    const over = { registration_closes_at: '2026-12-14T05:00:00Z' }
    for (const viewer of [teacher, admin]) {
      const seen = await page(viewer, { hackathon: over })
      expect(seen).toMatchObject({ status: 'registration_open', shownStatus: 'announced' })
      expect(seen.organiser!.next).toBe('in_progress')
      expect((await page(viewer)).shownStatus).toBe('registration_open')
    }
  })

  it('knows whether it is the school of the reader, also of one who waits for the confirmation', async () => {
    const own = async (viewer: Viewer) => (await page(viewer)).ownSchool
    expect(await own(unconfirmed)).toBe(true)
    expect(await own(visitor)).toBe(false)
    expect(await own(admin)).toBe(false)
  })

  it('shows others the announcement only', async () => {
    const led = [team('a')]
    expect(await page(visitor, { teams: led, showcase: { data: [{ id: 'h', teams_count: 7 }] } })).toMatchObject({
      state: 'readOnly',
      ledTeams: [],
      myTeam: null,
      organiser: null,
      teams: 7,
    })
    expect(db.rpc.mock.calls).toEqual([
      ['hackathon_submissions', { p_hackathon_id: 'h' }],
      ['showcase_hackathons', { p_limit: 50 }],
    ])
    expect(await page(who({ isStaff: true, schoolId: 'another' }))).toMatchObject({ organiser: null })
    expect(await page(unconfirmed)).toMatchObject({ state: 'readOnly', organiser: null })
  })

  it('names each partner once: that of the hackathon, then those of the school', async () => {
    const at = (id: string, sort_order: number, on_certificates = true) => ({
      on_certificates,
      sort_order,
      partners: partner(id),
    })
    const bi = partner('BI', 'bi/seal.png')
    const seen = await page(student, {
      hackathon: {
        partners: bi,
        // The last one is not active: RLS returns the row without the partner.
        schools: {
          school_partners: [
            at('hidden', 0, false),
            { ...at('BI', 2), partners: bi },
            at('BINOM', 1),
            { ...at('x', 3), partners: null },
          ],
        },
      },
    })
    expect(seen.partners).toEqual([
      { name: 'BI ru', sealUrl: 'https://files.test/partner-assets/bi/seal.png' },
      { name: 'BINOM ru', sealUrl: null },
    ])
  })

  it('gives the organisers the teams with their materials, under the original names', async () => {
    const file = (id: string, position: number, mime_type: string, file_name: string | null) => ({
      id,
      position,
      mime_type,
      file_name,
      size_bytes: 2_500_000,
      storage_path: `w/${id}`,
    })
    const places = [
      place('a'),
      place('b', team('b', { team_members: [mate('me', '1', { profiles: null })] })),
      place('c'),
    ]
    const handedIn = { data: [sent('c', '2026-12-20T13:00:00Z', null), sent('a', '2026-12-20T12:42:00Z')] }
    const work = {
      body: 'Описание',
      links: [{ url: 'https://github.com/x/y', label: 'evil' }, { url: 'http://plain.kz' }],
      files: [file('f1', 1, 'application/pdf', 'Отчёт Тестов.pdf'), file('f2', 2, 'image/png', null)],
    }
    for (const viewer of [teacher, admin]) {
      db.rpc.mockClear()
      const { organiser, state } = await page(viewer, { places, handedIn, work })
      expect(state).toBe('readOnly')
      expect(organiser!.next).toBe('in_progress')
      expect(organiser!.teams).toMatchObject([
        {
          id: 'a',
          members: [
            { name: 'me', grade: '10 класс' },
            { name: 'anna', grade: '10 класс' },
          ],
          registeredAt: '11 дек., 12:00',
          submittedAt: '20 дек., 17:42',
          belowMin: false,
        },
        { id: 'b', members: [{ name: null, grade: null }], submittedAt: null, belowMin: true, submission: null },
        // Handed in, and the work was deleted with the account of its author
        { id: 'c', submittedAt: '20 дек., 18:00', submission: null },
      ])
      // What was handed in is asked once, and nothing about a work that is gone
      expect(db.rpc.mock.calls).toEqual([
        ['hackathon_submissions', { p_hackathon_id: 'h' }],
        ['get_work', { p_work_id: 'w' }],
      ])
      expect(organiser!.teams[0]!.submission).toEqual({
        workId: 'w',
        description: 'Описание',
        links: [{ url: 'https://github.com/x/y', label: 'github.com', kind: 'repo' }],
        files: [
          { id: 'f1', position: 1, name: 'Отчёт Тестов.pdf', kind: 'pdf', sizeLabel: '2,4 МБ', thumbUrl: null },
          {
            id: 'f2',
            position: 2,
            name: expect.stringContaining('2'),
            kind: 'image',
            sizeLabel: '2,4 МБ',
            thumbUrl: 'https://files.test/w/f2?token=1',
          },
        ],
      })
      expect(JSON.stringify(organiser)).not.toContain('storage_path')
    }
  })

  it('is not there for who may not see it', async () => {
    database({
      hackathons: { data: null },
      hackathon_teams: { data: [] },
      teams: { data: [] },
      certificates: { count: 0 },
    })
    db.rpc.mockReturnValue({ data: [] })
    expect(await getHackathonPage(student, 'h', 'ru', now)).toBeNull()
  })
})

describe('the form', () => {
  const partners = { data: [partner('BI')] }

  it('starts empty, for the school only', async () => {
    database({ partners })
    expect(await getHackathonForm(teacher, null, 'ru')).toEqual({
      status: null,
      locked: [],
      partners: [{ id: 'BI', name: 'BI ru' }],
      values: {
        id: null,
        title: '',
        summary: '',
        description: '',
        registrationOpensAt: '',
        registrationClosesAt: '',
        startsAt: '',
        endsAt: '',
        submissionDeadline: '',
        minTeamSize: 2,
        maxTeamSize: 5,
        maxTeams: null,
        partnerId: null,
        visibility: 'school',
      },
    })
  })

  it('shows a stored hackathon on the clock of Almaty, and what is locked', async () => {
    database({
      partners,
      hackathons: { data: { ...row, status: 'in_progress', partner_id: 'BI', visibility: 'public' } },
    })
    expect(await getHackathonForm(teacher, 'h', 'ru')).toMatchObject({
      status: 'in_progress',
      locked: lockedFields('in_progress'),
      values: {
        id: 'h',
        summary: '',
        registrationOpensAt: '',
        registrationClosesAt: '2026-12-18T18:00',
        startsAt: '2026-12-20T10:00',
        endsAt: '2026-12-21T18:00',
        submissionDeadline: '2026-12-21T16:00',
        partnerId: 'BI',
        visibility: 'public',
      },
    })
  })

  it('is for the staff of that school', async () => {
    database({ partners, hackathons: { data: { ...row, school_id: 'another' } } })
    expect(await getHackathonForm(teacher, 'h', 'ru')).toBeNull()
    database({ partners, hackathons: { data: null } })
    expect(await getHackathonForm(teacher, 'h', 'ru')).toBeNull()
    db.queries.length = 0
    expect(await getHackathonForm(student, null, 'ru')).toBeNull()
    expect(db.queries).toEqual([])
  })

  it('locks more with every step', () => {
    const count = (status: HackathonStatus) => lockedFields(status).length
    expect(
      ['announced', 'registration_open', 'in_progress', 'judging', 'finished'].map((s) => count(s as never)),
    ).toEqual([0, 0, 6, 8, 8])
    for (const field of ['title', 'summary', 'description', 'partnerId', 'visibility'] as const)
      expect(lockedFields('finished')).not.toContain(field)
    expect(lockedFields('in_progress')).not.toContain('submissionDeadline')
  })
})
