// @vitest-environment node
// What the pages of the launch get to see (prompt P6 §6). The rows themselves are guarded by RLS and column grants: pgTAP 041.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { coordinatorStats, liveStats } from '@/features/launch/stats'
import { stateValues, textIn, textsOf } from '@/features/launch/texts'
import type { Viewer } from '@/lib/auth/viewer'
import { callOf, mockDb, refused, type Answer, type Asked } from '../export/mock-db'
import { admin, schoolAdmin, student, teacher } from '../export/people'

const world = vi.hoisted(() => ({
  db: { client: {} } as { client: object },
  guest: { client: {} } as { client: object },
  claims: null as object | null,
  user: vi.fn<() => Promise<unknown>>(),
}))
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), cache: (fn: unknown) => fn }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    ...world.db.client,
    auth: {
      getClaims: async () => ({ data: world.claims && { claims: world.claims }, error: null }),
      getUser: world.user,
    },
  }),
  createLetterClient: () => world.guest.client,
}))
const q = await import('@/features/launch/queries')

const NOW = new Date('2026-12-28T05:00:00Z') // 10:00 in Almaty
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString()
const C = '60000000-0000-4000-a000-000000000009'
const TOKEN = 'k3JxN0secretsecret0x'
const EMAIL = 'aruzhan.s@example.test'

const row = {
  id: C,
  slug: 'binom',
  school_id: 'school-1', // the school of the people in ../export/people
  title: 'Запуск',
  prize_label: { ru: '1 позиция в буфете', kk: 'Буфеттен 1 тағам' },
  redeem_location: { ru: 'Буфет, 1 этаж', kk: '' },
  mode: 'test',
  status: 'live',
  registration_starts_at: at(-60),
  registration_ends_at: at(60),
  redeem_starts_at: at(-60),
  redeem_ends_at: at(180),
  issuance_paused: false,
  max_coupons: 300,
  issued_count: 2,
  redeemed_count: 1,
  eligible_roles: ['student'],
  require_telegram: false,
  initiative_id: null,
  schools: { name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: null },
}
const coupon = {
  id: 'coupon-1',
  token: TOKEN,
  short_code: 'K7MP42QX',
  status: 'active',
  redeemed_at: null,
  is_test: false,
  campaigns: row,
}

type Answers = Record<string, Answer | ((asked: Asked) => Answer)>
const db = (answers: Answers) =>
  mockDb((asked) => {
    const answer = answers[asked.from]
    if (!answer) throw new Error(`nobody may ask for ${asked.from} here`)
    return typeof answer === 'function' ? answer(asked) : answer
  })
const given = (answers: Answers) => {
  const made = db(answers)
  world.db = made
  return made
}
const publicly = (answer: Answer) => {
  const made = db({ campaigns: answer })
  world.guest = made
  return made
}
/** The columns of every select on `campaigns`, the embedded one included */
const columnsOf = (asked: Asked[]) => asked.map((one) => String(callOf(one, 'select')?.[0] ?? '')).join(' | ')

const log = vi.spyOn(console, 'error')
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.clearAllMocks()
  log.mockImplementation(() => {})
  world.claims = { sub: 'viewer-1', email: 'old@example.test' }
  world.user.mockResolvedValue({ data: { user: { email: EMAIL } }, error: null })
  given({})
  publicly({ data: row })
})
afterEach(() => vi.useRealTimers())

describe('getCampaignForGo', () => {
  it('one read by a guest, with its columns by name', async () => {
    const guest = publicly({ data: row })
    expect(await q.getCampaignForGo('binom')).toMatchObject({
      id: C,
      slug: 'binom',
      school: { ru: 'Школа BINOM', kk: 'BINOM мектебі', en: null },
      prize: { ru: '1 позиция в буфете', kk: 'Буфеттен 1 тағам', en: null },
      place: { ru: 'Буфет, 1 этаж', kk: null, en: null },
      isTest: true,
    })
    expect(guest.asked).toHaveLength(1)
    // «permission denied» for the whole row (docs/03 §7.4)
    expect(columnsOf(guest.asked)).not.toMatch(/\*|description|created_by|redeemed_count/)
  })

  it('the partners of the school come in the same read, in their order and as names only', async () => {
    const partner = (name: string, sort_order: number) => ({
      partners: { name_ru: name, name_kk: null, name_en: `${name} (en)`, sort_order },
    })
    const guest = publicly({
      // One that is switched off is hidden from guests: its link stays, without a partner
      data: {
        ...row,
        schools: { ...row.schools, school_partners: [partner('BI Group', 2), { partners: null }, partner('BINOM', 1)] },
      },
    })
    expect((await q.getCampaignForGo('binom'))?.partners).toEqual([
      { ru: 'BINOM', kk: null, en: 'BINOM (en)' },
      { ru: 'BI Group', kk: null, en: 'BI Group (en)' },
    ])
    expect(guest.asked).toHaveLength(1)
    expect(columnsOf(guest.asked)).not.toMatch(/seal|logo|website/)
  })

  it('a school without partners, and one that is switched off', async () => {
    publicly({ data: row })
    expect((await q.getCampaignForGo('binom'))?.partners).toEqual([])
    publicly({ data: { ...row, schools: null } })
    expect(await q.getCampaignForGo('binom')).toMatchObject({ school: { ru: '', kk: null, en: null }, partners: [] })
  })

  it('nothing is asked for an address that is none; a campaign nobody knows is null', async () => {
    const guest = publicly({ data: null })
    expect(await q.getCampaignForGo('../admin')).toBeNull()
    expect(await q.getCampaignForGo('binom')).toBeNull()
    expect(guest.asked).toHaveLength(1)
  })

  it('no answer is not «no campaign»', async () => {
    publicly(refused(`timeout ${EMAIL}`, '57014'))
    await expect(q.getCampaignForGo('binom')).rejects.toThrow(/^launch\.campaign: 57014$/)
  })
})

describe('getGoViewer', () => {
  const mine: Answers = {
    profiles: { data: { onboarded_at: at(-1) } },
    profile_private: { data: { first_name: 'Аружан', last_name: 'Сейткали' } },
    coupons: { data: null },
  }

  it('a guest costs no read at all', async () => {
    world.claims = null
    const asked = given({})
    expect(await q.getGoViewer(C)).toEqual({ signedIn: false })
    expect(asked.asked).toEqual([])
    expect(world.user).not.toHaveBeenCalled()
  })

  it('knows the names and the address of today', async () => {
    given(mine)
    expect(await q.getGoViewer(C)).toEqual({
      signedIn: true,
      onboarded: true,
      firstName: 'Аружан',
      lastName: 'Сейткали',
      email: EMAIL,
      couponExists: false,
    })
  })

  it('an account that has gone is a guest, although its session lives on', async () => {
    given({ profiles: { data: null }, profile_private: { data: null }, coupons: { data: null } })
    world.user.mockResolvedValue({ data: { user: null }, error: { name: 'AuthApiError', status: 403 } })
    expect(await q.getGoViewer(C)).toEqual({ signedIn: false })
  })

  it('trouble with Auth signs nobody out', async () => {
    given(mine)
    world.user.mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0 } })
    expect(await q.getGoViewer(C)).toMatchObject({ signedIn: true, email: 'old@example.test' })
  })
})

describe('getCouponPage', () => {
  const open = (answer: Answer, slug: string | null = 'binom') => {
    const asked = given({ coupons: answer, profile_private: { data: { first_name: 'Аружан' } } })
    return { asked, page: q.getCouponPage(student, slug, 'kk') }
  }

  it('the card, with words in the language of the reader', async () => {
    const { asked, page } = open({ data: coupon })
    const shown = (await page)!
    expect(shown).toMatchObject({
      serverNow: NOW.toISOString(),
      state: 'active',
      campaign: { title: 'Запуск', school: 'BINOM мектебі', prize: 'Буфеттен 1 тағам', place: 'Буфет, 1 этаж' },
      coupon: { shortCode: 'K7MP-42QX', isTest: false, redeemedTime: null, holder: { firstName: 'Аружан' } },
    })
    expect(callOf(asked.asked[0]!, 'eq')).toEqual(['user_id', 'viewer-1']) // the admin may read everybody's
    // The token is in the picture and in the copy for the phone, nowhere else
    expect(shown.coupon!.offline).toMatchObject({ token: TOKEN, short_code: 'K7MP-42QX', holder: { grade: 9 } })
    expect(JSON.stringify({ ...shown, coupon: { ...shown.coupon, offline: null } })).not.toContain(TOKEN)
  })

  it.each([
    [{ status: 'redeemed', redeemed_at: at(-30) }, {}, 'redeemed'],
    [{ status: 'void' }, {}, 'void'],
    [{}, { redeem_ends_at: at(-1) }, 'ended'],
  ])('%o %o is %s', async (over, campaign, state) => {
    const { page } = open({ data: { ...coupon, ...over, campaigns: { ...row, ...campaign } } })
    const shown = (await page)!
    expect(shown.state).toBe(state)
    if (state === 'redeemed') expect(shown.coupon!.redeemedTime).toBe('09:30')
    if (state === 'ended') expect(shown.values.time).toBe('09:59')
  })

  it('without a coupon the campaign says why', async () => {
    publicly({ data: { ...row, registration_starts_at: at(90) } })
    const shown = (await open({ data: null }).page)!
    expect(shown).toMatchObject({ state: 'not_started', values: { time: '11:30' }, coupon: null, campaign: { id: C } })
  })

  it('a wrong address in ?c= is «not found»; without an address there is just nothing', async () => {
    publicly({ data: null })
    const wrong = open({ data: null }, 'НЕТ')
    expect(await wrong.page).toMatchObject({ state: 'not_found', campaign: null, coupon: null, values: { slug: '' } })
    const newest = open({ data: null }, null)
    expect(await newest.page).toBeNull()
    expect(newest.asked.asked[0]!.calls).toContainEqual(['eq', 'campaigns.status', 'live'])
  })
})

describe('getActiveCoupon', () => {
  it('for students, while it still buys something', async () => {
    const asked = given({ coupons: { data: { campaigns: { slug: 'binom' } } } })
    expect(await q.getActiveCoupon(student)).toEqual({ slug: 'binom' })
    const { calls } = asked.asked[0]!
    expect(calls).toContainEqual(['eq', 'user_id', 'viewer-1'])
    expect(calls).toContainEqual(['eq', 'status', 'active'])
    expect(calls).toContainEqual(['or', expect.stringContaining(`redeem_ends_at.gt.${at(0)}`), expect.anything()])
    given({})
    expect(await q.getActiveCoupon(admin)).toBeNull()
  })

  it('the start page opens without it', async () => {
    given({ coupons: refused(`row of ${EMAIL}`, '57014') })
    expect(await q.getActiveCoupon(student)).toBeNull()
    expect(log.mock.calls).toEqual([[{ scope: 'launch.active_coupon', code: '57014' }]])
  })
})

describe('getScanCampaigns', () => {
  const scanner: Viewer = {
    ...student,
    liveGrants: [
      { scope: 'campaign', id: C, expiresAt: null },
      { scope: 'initiative', id: 'an-action', expiresAt: null },
    ],
  }

  it('the campaigns of the grants; the admin tries every one', async () => {
    const asked = given({ campaigns: { data: [row] } })
    expect(await q.getScanCampaigns(scanner)).toEqual([
      {
        id: C,
        slug: 'binom',
        title: 'Запуск',
        prize: '1 позиция в буфете',
        isTest: true,
        startsAt: at(-60),
        endsAt: at(180),
      },
    ])
    expect(callOf(asked.asked[0]!, 'in')).toEqual(['id', [C]])
    await q.getScanCampaigns(admin)
    expect(callOf(asked.asked[1]!, 'in')).toBeUndefined()
  })

  it.each([
    ['a student', student],
    ['a teacher', teacher],
  ])('%s without a grant asks nothing', async (_, viewer) => {
    const asked = given({})
    expect(await q.getScanCampaigns(viewer)).toEqual([])
    expect(asked.asked).toEqual([])
  })
})

describe('the pages of staff', () => {
  const STATS = {
    state: 'open',
    mode: 'test',
    new_accounts: 1,
    issued: 2,
    redeemed: 1,
    max: 300,
    remaining: 298,
    blocked_repeats: 0,
    server_time: at(0),
    recent: [{ first_name: 'Аружан' }],
  }
  const everything: Answers = {
    campaigns: { data: row },
    'rpc:campaign_live_stats': { data: STATS },
    coordinator_grants: {
      data: [
        { id: 'g1', user_id: 'u1', expires_at: at(300), profiles: { display_name: 'Тимур А.', grade: 10 } },
        { id: 'g2', user_id: 'u2', expires_at: null, profiles: null }, // has left the school
      ],
    },
    coupon_scans: (asked) =>
      callOf(asked, 'select')![1] // a count
        ? { count: 4 }
        : { data: [{ id: 7, scanned_at: at(-3), result: 'redeemed', reason: null, is_test: true, profiles: null }] },
    coupons: { count: 2 },
    school_partners: {
      data: [{ partners: { name_ru: 'БИ Групп', name_kk: null, name_en: 'BI Group', seal_path: null } }],
    },
  }
  const foreign: Viewer = { ...schoolAdmin, schoolId: 'school-2' }

  it('a coordinator whose access ends before the last coupons can be used is marked', async () => {
    const grant = (id: string, expires_at: string | null) => ({ id, user_id: id, expires_at, profiles: null })
    given({
      ...everything,
      coordinator_grants: { data: [grant('before', at(179)), grant('at the end', at(180)), grant('no end', null)] },
    })
    const campaign = await q.getCampaignAdmin(admin, 'binom', 'ru')
    expect(typeof campaign === 'object' && campaign?.coordinators.map((c) => [c.grantId, c.endsEarly])).toEqual([
      ['before', true],
      ['at the end', false],
      ['no end', false],
    ])
  })

  it('the admin: settings as they were typed, and what a reset would delete', async () => {
    given(everything)
    expect(await q.getCampaignAdmin(admin, 'binom', 'ru')).toMatchObject({
      state: 'open',
      issued: 2,
      redeemed: 1,
      coordinators: [
        { grantId: 'g2', name: null, grade: null, until: null },
        { grantId: 'g1', name: 'Тимур А.', grade: '10 класс' },
      ],
      scans: [{ id: 7, time: '09:57', result: 'redeemed', by: null, isTest: true }],
      settings: {
        prize_label: { ru: '1 позиция в буфете', kk: 'Буфеттен 1 тағам', en: '' },
        registration_starts_at: '2026-12-28T09:00',
        redeem_ends_at: '2026-12-28T13:00',
        max_coupons: '300',
        initiative_id: '',
      },
      testData: { coupons: 2, scans: 4 },
    })
  })

  it('a school admin runs the own campaign without its settings', async () => {
    const asked = given({ ...everything, coupons: refused('not asked') })
    expect(await q.getCampaignAdmin(schoolAdmin, 'binom', 'ru')).toMatchObject({ settings: null, testData: null })
    expect(asked.names()).not.toContain('coupons')
  })

  it.each([
    ['the campaign of another school', foreign],
    ['a teacher', teacher],
    ['a student', student],
  ])('%s is forbidden, and nothing more is read', async (_, viewer) => {
    const asked = given({ campaigns: { data: row } })
    expect(await q.getCampaignAdmin(viewer, 'binom', 'ru')).toBe('forbidden')
    expect(await q.getPresenter(viewer, 'binom', 'ru')).toBe('forbidden')
    expect(await q.getCampaignExport(viewer, 'binom')).toBe('forbidden')
    expect(asked.names()).toEqual(['campaigns', 'campaigns', 'campaigns'])
  })

  it('the list and the choices of the form', async () => {
    const asked = given({ campaigns: { data: [row] }, schools: { data: [] }, initiatives: { data: [] } })
    expect(await q.getCampaignList(schoolAdmin, 'ru')).toMatchObject([{ slug: 'binom', school: 'Школа BINOM' }])
    expect(callOf(asked.asked[0]!, 'eq')).toEqual(['school_id', 'school-1'])
    expect(await q.getCampaignList(teacher, 'ru')).toEqual([])
    expect(await q.getCampaignFormOptions(schoolAdmin, 'ru')).toEqual({ schools: [], initiatives: [] })
    expect(asked.names()).toEqual(['campaigns'])
  })

  it('the big screen has numbers and nobody on it', async () => {
    given(everything)
    const shown = await q.getPresenter(admin, 'binom', 'ru')
    expect(shown).toMatchObject({
      address: 'localhost:3000/go/binom',
      opensAt: '09:00',
      redeemUntil: '13:00',
      partners: [{ name: 'БИ Групп', sealUrl: null }],
      stats: { issued: 2, redeemed: 1, remaining: 298 },
    })
    expect(JSON.stringify(shown)).not.toContain('Аружан')
  })

  it('the big screen opens without the partners', async () => {
    given({ ...everything, school_partners: refused('fetch failed', '') })
    expect(await q.getPresenter(admin, 'binom', 'en')).toMatchObject({ partners: [], stats: { issued: 2 } })
    expect(log.mock.calls).toEqual([[{ scope: 'launch.partners', code: 'no_answer' }]])
  })

  it('both open without the numbers', async () => {
    given({ ...everything, 'rpc:campaign_live_stats': refused('fetch failed', '') })
    expect(await q.getPresenter(admin, 'binom', 'ru')).toMatchObject({ stats: null })
    expect(await q.getCampaignAdmin(admin, 'binom', 'ru')).toMatchObject({ stats: null })
    expect(log.mock.calls[0]).toEqual([{ scope: 'launch.stats', code: 'no_answer' }])
  })

  it('the file has every coupon, also after the first thousand', async () => {
    const coupons = Array.from({ length: 2345 }, (_, i) => ({ short_code: String(i) }))
    const asked = given({
      campaigns: { data: { id: C, school_id: 'school-1' } },
      'rpc:staff_export_campaign': (one) => {
        const [from, to] = callOf(one, 'range') as [number, number]
        return { data: coupons.slice(from, to + 1) }
      },
    })
    expect(await q.getCampaignExport(schoolAdmin, 'binom')).toEqual(coupons)
    expect(asked.names().filter((name) => name.startsWith('rpc:'))).toHaveLength(3)
  })
})

describe('the numbers of a campaign', () => {
  it('a coordinator gets fewer of them, others none', () => {
    const few = { issued: 2, redeemed: 1 }
    expect(coordinatorStats(few)).toEqual(few)
    expect(liveStats(few)).toBeNull()
    for (const nothing of [null, undefined, [], 'no', {}]) expect(coordinatorStats(nothing)).toBeNull()
  })
})

describe('the words of a campaign', () => {
  it('Russian stands in for a language nobody has filled in', () => {
    const texts = textsOf({ ru: 'Буфет', kk: '', en: 5 })
    expect(texts).toEqual({ ru: 'Буфет', kk: null, en: null })
    expect([textIn(texts, 'kk'), textIn(texts, 'en')]).toEqual(['Буфет', 'Буфет'])
    for (const nothing of [null, undefined, [], 'Буфет'])
      expect(textsOf(nothing)).toEqual({ ru: '', kk: null, en: null })
  })

  it('an address is only given to the state that names it', () => {
    const campaign = { ...row, school: textsOf({ ru: 'Школа BINOM' }) }
    expect(stateValues('confirm', 'binom', campaign, 'ru', EMAIL).email).toBe(EMAIL)
    expect(stateValues('rate', 'binom', campaign, 'ru', EMAIL).email).toBeNull()
  })

  it('a start on another day has its date, one of today and every other state has none', () => {
    const opens = (minutes: number) => ({ ...row, school: textsOf(null), registration_starts_at: at(minutes) })
    const values = (state: 'not_started' | 'paused', minutes: number) =>
      stateValues(state, 'binom', opens(minutes), 'ru')
    expect(values('not_started', 90)).toMatchObject({ time: '11:30', date: undefined })
    expect(values('not_started', 24 * 60)).toMatchObject({ time: '10:00', date: '29.12' })
    expect(values('paused', 24 * 60)).toMatchObject({ time: null, date: undefined })
  })
})
