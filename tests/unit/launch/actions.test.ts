// @vitest-environment node
// What the actions of the launch answer (prompt P6 §5.5). Who may do what is up to the database: pgTAP 041.
import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as a from '@/features/launch/actions'
import { decodeLaunchCookie, LAUNCH_COOKIE } from '@/features/launch/complete-profile'
import * as go from '@/features/launch/go-actions'
import * as t from '@/features/launch/telemetry'
import type { LaunchFormValues } from '@/features/launch/types'
import { callOf, mockDb, refused, type Answer, type Asked } from '../export/mock-db'
import { admin, schoolAdmin } from '../export/people'

const NOW = new Date('2026-12-28T05:00:00Z') // 10:00 in Almaty
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString()
const C = '60000000-0000-4000-a000-000000000009'
const S = '00000000-0000-4000-a000-000000000001'
const U = '10000000-0000-4000-a000-000000000002'
const EMAIL = 'aruzhan.s@example.test'
const TOKEN = 'k3JxN0secretsecret0x'

const world = vi.hoisted(() => ({
  viewer: null as unknown,
  db: { client: {} } as { client: object },
  guest: { client: {} } as { client: object },
  /** What `getClaims()` gives back */
  auth: {} as object,
  google: vi.fn<(options: unknown) => Promise<unknown>>(),
  headers: {} as Record<string, string>,
  jar: new Map<string, { value: string; options: object }>(),
  track: vi.fn(),
  flush: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  redirect: (to: string, type = 'push') => {
    throw new Error(`REDIRECT ${type} ${to}`)
  },
}))
vi.mock('next/cache', () => ({ refresh: world.refresh }))
vi.mock('next/server', () => ({ after: (task: () => unknown) => void task() }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(world.headers),
  cookies: async () => ({
    set: (name: string, value: string, options: object) => void world.jar.set(name, { value, options }),
  }),
}))
vi.mock('next-intl/server', () => ({ getLocale: async () => 'ru' }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => world.viewer }))
vi.mock('@/features/analytics/track', () => ({ track: world.track }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: world.flush }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    ...world.db.client,
    auth: { getClaims: async () => world.auth, signInWithOAuth: world.google },
  }),
  createLetterClient: () => world.guest.client,
}))

const campaign = {
  id: C,
  slug: 'binom',
  school_id: S,
  title: 'Запуск',
  prize_label: { ru: '1 позиция в буфете' },
  redeem_location: { ru: 'Буфет, 1 этаж' },
  mode: 'test',
  status: 'live',
  registration_starts_at: at(-60),
  registration_ends_at: at(60),
  redeem_starts_at: at(-60),
  redeem_ends_at: at(180),
  issuance_paused: false,
  max_coupons: 300,
  issued_count: 2,
  schools: { name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: null },
}

type Answers = Record<string, Answer | ((asked: Asked) => Answer)>
/** By table or `rpc:name`; what nobody thought of is refused */
function given(answers: Answers) {
  const db = mockDb((asked) => {
    const answer = answers[asked.from]
    if (!answer) throw new Error(`nobody may ask for ${asked.from} here`)
    return typeof answer === 'function' ? answer(asked) : answer
  })
  world.db = db
  return db
}
/** What a guest reads of the campaign */
const publicly = (over: object | null = {}) =>
  void (world.guest = mockDb(() => ({ data: over && { ...campaign, ...over } })))
const signedIn = (provider = 'google') =>
  void (world.auth = { data: { claims: { sub: U, email: EMAIL, app_metadata: { provider } } }, error: null })

const filled = { first_name: ' Аружан ', last_name: 'Сейткали', grade: '9', accept_terms: 'on' }
const values: LaunchFormValues = { first_name: 'Аружан', last_name: 'Сейткали', grade: '9', accept_terms: true }
function formOf(fields: Record<string, string | string[]>) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) form.append(name, one)
  return form
}
const google = (fields: Record<string, string> = filled, slug = 'binom') =>
  go.startLaunchGoogle(slug, null, formOf(fields))
const lastStep = (fields: Record<string, string> = filled, slug = 'binom') =>
  go.completeLaunchProfile(slug, null, formOf(fields))

const log = vi.spyOn(console, 'error')
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.clearAllMocks()
  log.mockImplementation(() => {})
  world.jar.clear()
  world.headers = { origin: 'https://preview.example.test', 'user-agent': 'Android' }
  world.viewer = admin
  world.google.mockResolvedValue({ data: { url: 'https://accounts.google.test/o' }, error: null })
  signedIn()
  publicly()
  given({})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  // Whatever happened: no name, address, code or token in the log
  for (const secret of ['Аружан', 'Сейткали', EMAIL, TOKEN])
    expect(JSON.stringify(log.mock.calls)).not.toContain(secret)
})

describe('startLaunchGoogle', () => {
  it('keeps the form in the cookie that the callback reads, and goes to Google', async () => {
    await expect(google()).rejects.toThrow('REDIRECT push https://accounts.google.test/o')
    const { value, options } = world.jar.get(LAUNCH_COOKIE)!
    expect(decodeLaunchCookie(value)).toEqual({
      slug: 'binom',
      first_name: 'Аружан',
      last_name: 'Сейткали',
      grade: 9,
      locale: 'ru',
      privacy_version: expect.any(String),
    })
    expect(options).toEqual({ httpOnly: true, secure: false, sameSite: 'lax', path: '/', maxAge: 900 })
    expect(world.google).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: 'https://preview.example.test/auth/callback?next=%2Fgo%2Fbinom',
        queryParams: { prompt: 'select_account' }, // the next student on this phone is somebody else (FM-24)
      },
    })
  })

  it('without an Origin header Google returns to the host that was asked; the cookie is Secure in production', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    world.headers = { host: '10.0.0.1:3000', 'x-forwarded-host': 'qadam.example.test' }
    await expect(google()).rejects.toThrow('accounts.google.test')
    expect(world.google.mock.calls[0]![0]).toMatchObject({
      options: { redirectTo: 'https://qadam.example.test/auth/callback?next=%2Fgo%2Fbinom' },
    })
    expect(world.jar.get(LAUNCH_COOKIE)!.options).toMatchObject({ secure: true })
  })

  it('gives a form with mistakes back as it was typed, without a cookie', async () => {
    expect(await google({ first_name: ' Аружан ', grade: '4' })).toEqual({
      values: { first_name: 'Аружан', last_name: '', grade: '4', accept_terms: false },
      error: {
        key: 'launch.profile.errRequired',
        field: 'last_name',
        more: [
          { key: 'launch.profile.errRequired', field: 'grade' },
          { key: 'launch.profile.errConsent', field: 'accept_terms' },
        ],
      },
    })
    expect(world.jar.size).toBe(0)
    expect(world.google).not.toHaveBeenCalled()
  })

  it('an address that is none never reaches a cookie or a URL', async () => {
    expect((await google(filled, '../admin')).refusal).toMatchObject({ state: 'not_found', values: { slug: '' } })
    expect(world.jar.size).toBe(0)
  })

  it.each([
    [{ data: { url: null }, error: { code: 'unexpected_failure', message: `down for ${EMAIL}` } }, 1],
    [{ data: { url: null }, error: null }, 0],
  ])('says on /go that Google did not start', async (answer, logged) => {
    world.google.mockResolvedValue(answer)
    await expect(google()).rejects.toThrow('REDIRECT push /go/binom?auth_error=google')
    expect(log).toHaveBeenCalledTimes(logged)
  })
})

describe('completeLaunchProfile, «Последний шаг»', () => {
  const NEW: Answer = { data: { onboarded_at: null } }
  const READY: Answer = { data: { onboarded_at: at(-1) } }
  const STUDENT: Answer = {
    data: { school_id: S, grade: 9, school_verified_at: at(0), school_verified_via: 'campaign' },
  }
  const COUPON: Answer = { data: [{ coupon_id: 'c', token: TOKEN }] }
  const TO_COUPON = 'REDIRECT replace /me/coupon?c=binom'

  it('makes the account, gets the coupon and goes to it', async () => {
    const db = given({ profiles: NEW, 'rpc:complete_onboarding': STUDENT, 'rpc:issue_launch_coupon': COUPON })
    await expect(lastStep()).rejects.toThrow(TO_COUPON)
    expect(db.names()).toEqual(['profiles', 'rpc:complete_onboarding', 'rpc:issue_launch_coupon'])
    expect(db.asked[1]!.args).toEqual({
      p_role: 'student',
      p_first_name: 'Аружан',
      p_last_name: 'Сейткали',
      p_grade: 9,
      p_campaign_slug: 'binom',
      p_school_id: S,
      p_accept_terms: true,
      p_privacy_version: expect.any(String),
      p_locale: 'ru',
    })
    expect(db.asked[2]!.args).toEqual({ p_campaign_slug: 'binom' })
    expect(world.flush).toHaveBeenCalledTimes(1)
    expect(world.refresh).toHaveBeenCalledTimes(1)
    const who = expect.objectContaining({ userId: U, role: 'student', schoolId: S, grade: 9 })
    expect(world.track.mock.calls).toEqual([
      ['signup_completed', { method: 'google', source: 'campaign' }, who],
      ['school_verified', { method: 'campaign' }, who],
    ])
  })

  it('sent again: the account is ready, so it only asks for the coupon', async () => {
    const db = given({ profiles: READY, 'rpc:issue_launch_coupon': COUPON })
    await expect(lastStep()).rejects.toThrow(TO_COUPON)
    expect(db.names()).toEqual(['profiles', 'rpc:issue_launch_coupon'])
    expect(world.track).not.toHaveBeenCalled()
  })

  it('sent from two tabs at once: the slower one is no mistake', async () => {
    const taken = refused('already_onboarded')
    given({ profiles: NEW, 'rpc:complete_onboarding': taken, 'rpc:issue_launch_coupon': COUPON })
    await expect(lastStep()).rejects.toThrow(TO_COUPON)
    expect(world.track).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
  })

  it('too early: the account is made and the countdown is on /me/coupon', async () => {
    publicly({ registration_starts_at: at(30) })
    given({ profiles: NEW, 'rpc:complete_onboarding': STUDENT, 'rpc:issue_launch_coupon': refused('campaign_closed') })
    await expect(lastStep()).rejects.toThrow(TO_COUPON)
    expect(world.flush).not.toHaveBeenCalled()
  })

  it('another refusal takes the place of the form', async () => {
    given({ profiles: NEW, 'rpc:complete_onboarding': STUDENT, 'rpc:issue_launch_coupon': refused('out_of_stock') })
    expect(await lastStep()).toEqual({
      values,
      refusal: {
        state: 'out_of_stock',
        values: { slug: 'binom', school: 'Школа BINOM', max: 300, time: null, email: null },
      },
    })
  })

  const required = (field: string) => ({ key: 'launch.profile.errRequired', field })
  it.each([
    ['name_required', { ...required('first_name'), more: [required('last_name')] }],
    ['grade_required', required('grade')],
  ])('%s of the database stands under the field', async (message, error) => {
    given({ profiles: NEW, 'rpc:complete_onboarding': refused(message) })
    expect(await lastStep()).toEqual({ values, error })
  })

  it('too many tries are a state', async () => {
    given({ profiles: NEW, 'rpc:complete_onboarding': refused('rate_limited', 'PT429') })
    expect((await lastStep()).refusal?.state).toBe('rate')
  })

  it.each(['not_authenticated', 'profile_missing'])('%s: the account has gone, back to /go', async (message) => {
    given({ profiles: { data: null }, 'rpc:complete_onboarding': refused(message) })
    await expect(lastStep()).rejects.toThrow('REDIRECT push /go/binom')
  })

  it('signed out meanwhile: back to /go', async () => {
    world.auth = { data: null, error: null }
    await expect(lastStep()).rejects.toThrow('REDIRECT push /go/binom')
  })

  it('no answer keeps what was typed for another try', async () => {
    const retry = { values, retry: true }
    given({ profiles: NEW, 'rpc:complete_onboarding': refused(`timeout for ${EMAIL}`, '57014') })
    expect(await lastStep()).toEqual(retry)
    expect(log.mock.calls).toEqual([[{ scope: 'launch.last_step', code: '57014' }]])
    given({ profiles: refused('fetch failed', '') })
    expect(await lastStep()).toEqual(retry)
    given({ profiles: NEW })
    world.guest = mockDb(() => refused('fetch failed', ''))
    expect(await lastStep()).toEqual(retry)
    world.auth = { data: null, error: new AuthRetryableFetchError('fetch failed', 0) }
    expect(await lastStep()).toEqual(retry)
  })

  it('no such campaign, or a draft: nobody is signed up for it', async () => {
    publicly(null)
    const db = given({ profiles: NEW })
    expect((await lastStep()).refusal?.state).toBe('not_found')
    expect(db.names()).toEqual(['profiles'])
    expect((await lastStep(filled, 'Нет такой')).refusal).toMatchObject({ state: 'not_found', values: { slug: '' } })
  })
})

describe('claimNow', () => {
  const claimed = (answer: Answer, onboarded: Answer = { data: { onboarded_at: at(-1) } }) =>
    given({ 'rpc:issue_launch_coupon': answer, profiles: onboarded })

  it('goes to the coupon in place of the page, so that «Back» does not claim again', async () => {
    claimed({ data: [{ coupon_id: 'c', token: TOKEN }] })
    await expect(go.claimNow('binom')).rejects.toThrow('REDIRECT replace /me/coupon?c=binom')
    expect(world.flush).toHaveBeenCalledTimes(1)
  })

  const plain = { slug: 'binom', school: 'Школа BINOM', max: 300, time: null, email: null }
  it.each([
    ['not_eligible', 'not_eligible', plain],
    ['duplicate_identity', 'duplicate', plain],
    ['email_domain_blocked', 'blocked', plain],
    ['account_not_confirmed', 'confirm', { ...plain, email: EMAIL }],
    ['telegram_required', 'telegram', plain],
    ['rate_limited', 'rate', plain],
    ['out_of_stock', 'out_of_stock', plain],
    ['campaign_not_found', 'not_found', { slug: 'binom', school: '', max: null, time: null, email: null }],
  ])('%s is the state %s', async (message, state, stateValues) => {
    claimed(refused(message))
    expect(await go.claimNow('binom')).toEqual({ retry: false, state, values: stateValues })
    expect(world.refresh).not.toHaveBeenCalled()
  })

  it.each([
    [{ registration_starts_at: at(90) }, 'not_started', '11:30'],
    [{ issuance_paused: true }, 'paused', null],
    [{ registration_ends_at: at(-1) }, 'issuing_ended', null],
    [{ status: 'closed' }, 'issuing_ended', null],
  ])('campaign_closed is looked at again: %o', async (over, state, time) => {
    publicly(over)
    claimed(refused('campaign_closed'))
    expect(await go.claimNow('binom')).toMatchObject({ retry: false, state, values: { time } })
  })

  it('closed when it was asked and open now: it has just started, so ask again', async () => {
    claimed(refused('campaign_closed'))
    expect(await go.claimNow('binom')).toEqual({ retry: true })
  })

  it('no answer: ask again, and the log has a code only', async () => {
    claimed(refused(`TypeError: fetch failed for ${EMAIL}`, ''))
    expect(await go.claimNow('binom')).toEqual({ retry: true })
    expect(log.mock.calls).toEqual([[{ scope: 'launch.claim', code: 'no_answer' }]])
    claimed(refused('fetch failed', ''), refused('fetch failed', ''))
    expect(await go.claimNow('binom')).toEqual({ retry: true })
    world.auth = { data: null, error: new AuthRetryableFetchError('fetch failed', 0) }
    expect(await go.claimNow('binom')).toEqual({ retry: true })
  })

  // The session of a deleted account lives on for an hour; the limiter of the database then breaks a foreign key.
  it.each([
    ['nobody has filled in the last step', refused('not_eligible'), { data: { onboarded_at: null } }],
    ['the account has gone', refused('violates foreign key constraint', '23503'), { data: null }],
  ])('%s: /go knows what to show', async (_, answer, profile) => {
    claimed(answer, profile)
    await expect(go.claimNow('binom')).rejects.toThrow('REDIRECT push /go/binom')
  })

  it('signed out: /go, not /login', async () => {
    world.auth = { data: null, error: null }
    await expect(go.claimNow('binom')).rejects.toThrow('REDIRECT push /go/binom')
  })

  it('an address that is none asks nobody', async () => {
    expect(await go.claimNow('/admin')).toMatchObject({ retry: false, state: 'not_found', values: { slug: '' } })
  })
})

describe('telemetry', () => {
  const PERSON: Answer = { data: { role: 'student', school_id: S, grade: 9 } }
  const timing = { couponId: C, ms: 41_000, src: 'poster' }

  it('the time to the coupon: once, with a range instead of the number', async () => {
    const db = given({
      profiles: PERSON,
      coupons: { data: { campaign_id: C, time_to_coupon_ms: null } },
      'rpc:report_time_to_coupon': {},
    })
    expect(await t.reportCouponTiming(timing)).toEqual({ ok: true })
    const coupon = db.asked.find(({ from }) => from === 'coupons')!
    expect(coupon.calls).toContainEqual(['eq', 'user_id', U])
    expect(db.asked.at(-1)!.args).toEqual({ p_coupon_id: C, p_ms: 41_000, p_src: 'poster' })
    expect(world.track.mock.calls).toEqual([
      [
        'coupon_issued',
        { campaign_id: C, provider: 'google', time_to_coupon_bucket: '30-60' },
        { userId: U, role: 'student', schoolId: S, grade: 9, locale: 'ru', userAgent: 'Android' },
      ],
    ])
  })

  it.each([
    ['noted before', { data: { campaign_id: C, time_to_coupon_ms: 9_000 } }],
    ['the coupon of somebody else', { data: null }],
  ])('%s: nothing is written', async (_, coupons) => {
    const db = given({ profiles: PERSON, coupons })
    expect(await t.reportCouponTiming(timing)).toEqual({ ok: true })
    expect(db.names()).not.toContain('rpc:report_time_to_coupon')
    expect(world.track).not.toHaveBeenCalled()
  })

  it.each([{ ...timing, ms: 999 }, { ...timing, ms: 1_800_001 }, { ...timing, src: 'tiktok' }, null])(
    'nobody is asked about %o',
    async (input) => {
      const db = given({})
      expect(await t.reportCouponTiming(input)).toEqual({ ok: true })
      expect(db.asked).toEqual([])
    },
  )

  it('a scan: the result and a range', async () => {
    given({ profiles: PERSON })
    const scan = { result: 'already_used', redeemedByMe: true, latencyMs: 700, code: 'K7MP42QX', token: TOKEN }
    expect(await t.trackCouponScan(scan)).toEqual({ ok: true })
    expect(world.track.mock.calls[0]!.slice(0, 2)).toEqual([
      'coupon_scan',
      { result: 'already_used', redeemed_by_me: true, latency_ms_bucket: '600-1500' },
    ])
  })

  it('a signed-out phone and a broken database are not told apart from a good answer', async () => {
    const scan = { result: 'redeemed', redeemedByMe: false, latencyMs: 10 }
    given({}) // everything throws
    expect(await t.trackCouponScan(scan)).toEqual({ ok: true })
    expect(await t.reportCouponTiming(timing)).toEqual({ ok: true })
    world.auth = { data: null, error: null }
    expect(await t.trackCouponScan(scan)).toEqual({ ok: true })
    expect(await t.reportCouponTiming(timing)).toEqual({ ok: true })
    expect(world.track).not.toHaveBeenCalled()
  })
})

describe('running a campaign', () => {
  const settings = {
    slug: 'spring',
    school_id: S,
    title: 'Весенний запуск',
    'prize_label.ru': '1 позиция в буфете',
    'redeem_location.ru': 'Буфет, 1 этаж',
    registration_starts_at: '2026-12-28T08:00',
    registration_ends_at: '2026-12-28T16:00',
    redeem_starts_at: '2026-12-28T08:00',
    redeem_ends_at: '2026-12-28T18:00',
    max_coupons: '300',
    initiative_id: '',
  }
  const create = (over: Record<string, string> = {}) => a.createCampaign(formOf({ ...settings, ...over }))
  const update = (over: Record<string, string> = {}) => a.updateCampaign(C, formOf({ ...settings, ...over }))
  const no = (key: string, field?: string, more: object = {}) => ({ ok: false, error: { key, field, ...more } })
  const written = (db: ReturnType<typeof given>, how: 'insert' | 'update') =>
    db.asked.map((asked) => callOf(asked, how)?.[0]).find(Boolean)

  it('a new one is written with the times of Almaty and opens', async () => {
    const db = given({ campaigns: {} })
    await expect(create()).rejects.toThrow('REDIRECT push /admin/campaigns/spring')
    expect(written(db, 'insert')).toEqual({
      slug: 'spring',
      school_id: S,
      title: 'Весенний запуск',
      prize_label: { ru: '1 позиция в буфете' },
      redeem_location: { ru: 'Буфет, 1 этаж' },
      registration_starts_at: '2026-12-28T08:00:00+05:00',
      registration_ends_at: '2026-12-28T16:00:00+05:00',
      redeem_starts_at: '2026-12-28T08:00:00+05:00',
      redeem_ends_at: '2026-12-28T18:00:00+05:00',
      max_coupons: 300,
      eligible_roles: ['student'],
      require_telegram: false,
      initiative_id: null,
    })
  })

  it('a slug that is taken, and an action of another school', async () => {
    given({ campaigns: refused('duplicate key value violates unique constraint', '23505') })
    expect(await create()).toEqual(no('launch.admin.errSlugTaken', 'slug'))
    given({ initiatives: { data: { school_id: C } }, campaigns: { data: { school_id: S, issued_count: 0 } } })
    expect(await create({ initiative_id: U })).toEqual(no('errors.invalid_input', 'initiative_id'))
    expect(await update({ initiative_id: U })).toEqual(no('errors.invalid_input', 'initiative_id'))
  })

  it('the settings, the mode and the reset are for the admin alone', async () => {
    world.viewer = schoolAdmin
    const db = given({})
    const forbidden = no('errors.forbidden')
    expect(await create()).toEqual(forbidden)
    expect(await update()).toEqual(forbidden)
    expect(await a.setCampaignMode({ campaignId: C, mode: 'live' })).toEqual(forbidden)
    expect(await a.resetCampaignTestData({ campaignId: C })).toEqual(forbidden)
    expect(db.asked).toEqual([])
  })

  it('an update leaves the slug and the school alone', async () => {
    const db = given({ campaigns: { data: { id: C, school_id: S, issued_count: 2 } } })
    expect(await update({ slug: 'other', school_id: C })).toEqual({ ok: true, data: undefined })
    const row = written(db, 'update') as object
    expect(Object.keys(row)).not.toContain('slug')
    expect(Object.keys(row)).not.toContain('school_id')
    expect(world.refresh).toHaveBeenCalledTimes(1)
  })

  it('fewer coupons than were given out: names how many there are by now', async () => {
    let issued = 40
    given({
      campaigns: (asked) =>
        callOf(asked, 'update')
          ? refused('new row for relation "campaigns" violates check constraint "campaigns_stock_ck"', '23514')
          : { data: { school_id: S, issued_count: issued++ } },
    })
    expect(await update({ max_coupons: '10' })).toEqual(
      no('launch.admin.errMaxBelowIssued', 'max_coupons', { values: { issued: '41' } }),
    )
  })

  it.each([
    ['no such campaign', { data: null }, 'errors.campaign_not_found'],
    ['no answer', refused('fetch failed', ''), 'errors.generic'],
  ])('update: %s', async (_, campaigns, key) => {
    given({ campaigns })
    expect(await update()).toMatchObject({ ok: false, error: { key } })
  })

  it('a coordinator may scan until two hours after the end', async () => {
    const db = given({ campaigns: { data: { redeem_ends_at: at(180) } }, 'rpc:grant_coordinator': {} })
    expect(await a.grantCampaignCoordinator({ campaignId: C, userId: U })).toEqual({ ok: true, data: undefined })
    expect(db.asked.at(-1)!.args).toMatchObject({
      p_user_id: U,
      p_scope: 'campaign',
      p_scope_id: C,
      p_expires_at: at(180 + 120),
    })
    expect(world.flush).toHaveBeenCalledTimes(1)
  })

  it.each([null, at(-121)])('nobody gets a grant without an end (%s)', async (redeem_ends_at) => {
    const db = given({ campaigns: { data: { redeem_ends_at } } })
    expect(await a.grantCampaignCoordinator({ campaignId: C, userId: U })).toEqual(no('errors.campaign_closed'))
    expect(db.names()).toEqual(['campaigns'])
  })

  it('the token of a test coupon stays inside its picture', async () => {
    given({ 'rpc:staff_issue_probe_coupon': { data: { coupon_id: 'c', token: TOKEN, short_code: 'K7MP42QX' } } })
    const answer = await a.issueProbeCoupon({ campaignId: C })
    expect(answer).toEqual({ ok: true, data: { svg: expect.stringMatching(/^<svg/), shortCode: 'K7MP-42QX' } })
    expect(JSON.stringify(answer)).not.toContain(TOKEN)
  })

  it('found coupons: a first name and an initial, or a gap where an account has none', async () => {
    const row = { coupon_id: 'c', short_code: 'K7MP42QX', status: 'active', is_test: false, issued_at: at(-5) }
    const db = given({
      'rpc:staff_find_coupons': {
        data: [
          {
            ...row,
            first_name: 'Аружан',
            last_initial: 'С',
            grade: 9,
            redeemed_at: at(-1),
            redeemed_by_name: 'Дана Т.',
          },
          { ...row, first_name: null, last_initial: null, grade: null, redeemed_at: null, redeemed_by_name: null },
        ],
      },
    })
    const found = await a.findCoupons({ campaignId: C, query: ' к7мр ' }) // typed in Cyrillic
    expect(db.asked[0]!.args).toEqual({ p_campaign_id: C, p_query: 'K7MP' })
    expect(found).toMatchObject({
      ok: true,
      data: [
        { holder: 'Аружан С.', grade: '9 класс', shortCode: 'K7MP-42QX', redeemedBy: 'Дана Т.' },
        { holder: null, grade: null, redeemedAt: null, redeemedBy: null },
      ],
    })
  })

  it('says what a switch of the mode and a reset have deleted', async () => {
    given({
      'rpc:admin_set_campaign_mode': { data: { mode: 'live', changed: true, coupons: 3, scans: 1, claim_keys: 3 } },
      'rpc:admin_reset_campaign_test_data': { data: { coupons: 2, scans: 0, claim_keys: 2 } },
    })
    expect(await a.setCampaignMode({ campaignId: C, mode: 'live' })).toEqual({
      ok: true,
      data: { mode: 'live', changed: true, coupons: 3, scans: 1 },
    })
    given({
      'rpc:admin_set_campaign_mode': { data: { mode: 'live', changed: false } },
      'rpc:admin_reset_campaign_test_data': { data: { coupons: 2, scans: 0, claim_keys: 2 } },
    })
    expect(await a.setCampaignMode({ campaignId: C, mode: 'live' })).toEqual({
      ok: true,
      data: { mode: 'live', changed: false, coupons: 0, scans: 0 },
    })
    expect(await a.resetCampaignTestData({ campaignId: C })).toEqual({ ok: true, data: { coupons: 2, scans: 0 } })
  })

  it('a refusal because of an old page reads the page again; other ones do not', async () => {
    const coupon = { couponId: C, reason: 'Потерян телефон', reinstate: false }
    given({ 'rpc:void_coupon': refused('invalid_transition') })
    expect(await a.voidCoupon(coupon)).toEqual({ ok: false, error: { key: 'errors.invalid_transition' } })
    expect(world.refresh).toHaveBeenCalledTimes(1)
    given({ 'rpc:void_coupon': refused(`row of ${EMAIL}`, 'XX000') })
    expect(await a.voidCoupon(coupon)).toEqual({ ok: false, error: { key: 'errors.generic' } })
    expect(world.refresh).toHaveBeenCalledTimes(1)
    expect(log.mock.calls.at(-1)).toEqual([{ scope: 'launch.void', code: 'XX000' }])
  })

  it('a wrong question never reaches the database', async () => {
    const db = given({})
    const invalid = { ok: false, error: { key: 'errors.invalid_input' } }
    expect(await a.setCampaignSwitches({ campaignId: C })).toMatchObject({ ok: false })
    expect(await a.revokeCampaignCoordinator({ grantId: "' or 1=1" })).toMatchObject(invalid)
    expect(await a.setCampaignMode({ campaignId: C, mode: 'real' })).toMatchObject(invalid)
    expect(await a.updateCampaign('x', formOf(settings))).toEqual(no('errors.campaign_not_found'))
    expect(db.asked).toEqual([])
  })
})
