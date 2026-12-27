import { describe, expect, expectTypeOf, it } from 'vitest'
import { PRIVACY_VERSION } from '@/config/legal'
import { decodeLaunchCookie, encodeLaunchCookie } from '@/features/launch/complete-profile'
import { launchProfileError, launchProfileForm, LaunchProfileInput, launchSlug } from '@/features/launch/go-schemas'
import {
  CAMPAIGN_LABEL_MAX,
  CAMPAIGN_TITLE,
  campaignForm,
  campaignIdSchema,
  campaignSchema,
  campaignUpdateSchema,
  coordinatorSchema,
  COUPONS_MAX,
  findSchema,
  modeSchema,
  revokeCoordinatorSchema,
  switchSchema,
  voidSchema,
} from '@/features/launch/schemas'
import { scanEventSchema, timingSchema } from '@/features/launch/telemetry-schemas'
import { formError } from '@/features/works/field-errors'
import type { Database } from '@/lib/supabase/types'
import ru from '../../../messages/ru.json'

const ID = '60000000-0000-4000-a000-000000000001'
const SCHOOL = '00000000-0000-4000-a000-000000000001'

const formData = (fields: Record<string, string | string[] | null>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields))
    for (const one of value === null ? [] : [value].flat()) form.append(name, one)
  return form
}

describe('the form on /go (docs/04 §4.4)', () => {
  const profile = { first_name: 'Аружан', last_name: 'Сейтқали', grade: '9', accept_terms: 'on' }
  const parse = (over: Record<string, string | null> = {}) =>
    LaunchProfileInput.safeParse(launchProfileForm(formData({ ...profile, ...over })))
  const problem = (over: Record<string, string | null>) => {
    const parsed = parse(over)
    return parsed.success ? null : launchProfileError(parsed.error)
  }
  const REQUIRED = 'launch.profile.errRequired'
  const CONSENT = 'launch.profile.errConsent'

  it('reads what a browser sends without scripts', () => {
    expect(parse().data).toEqual({ first_name: 'Аружан', last_name: 'Сейтқали', grade: 9, accept_terms: true })
  })

  it('tidies the names a phone keyboard leaves behind', () => {
    expect(parse({ first_name: ' Анна  Мария ', last_name: 'Ким\u200b ' }).data).toMatchObject({
      first_name: 'Анна Мария',
      last_name: 'Ким',
    })
  })

  it.each(['5', '11'])('takes grade %s', (grade) => expect(parse({ grade }).data?.grade).toBe(Number(grade)))

  it.each<[string, Record<string, string | null>, object]>([
    ['no first name', { first_name: '' }, { key: REQUIRED, field: 'first_name' }],
    ['a first name of spaces', { first_name: ' \u00a0 ' }, { key: REQUIRED, field: 'first_name' }],
    ['61 letters', { last_name: 'а'.repeat(61) }, { key: REQUIRED, field: 'last_name' }],
    ['no grade', { grade: null }, { key: REQUIRED, field: 'grade' }],
    ['grade 4', { grade: '4' }, { key: REQUIRED, field: 'grade' }],
    ['grade 12', { grade: '12' }, { key: REQUIRED, field: 'grade' }],
    ['half a grade', { grade: '9.5' }, { key: REQUIRED, field: 'grade' }],
    ['a grade that is wrong in two ways, once', { grade: '4.5' }, { key: REQUIRED, field: 'grade' }],
    ['a word for a grade', { grade: 'девятый' }, { key: REQUIRED, field: 'grade' }],
    ['no consent', { accept_terms: null }, { key: CONSENT, field: 'accept_terms' }],
    ['a consent somebody made up', { accept_terms: 'yes' }, { key: CONSENT, field: 'accept_terms' }],
  ])('refuses %s', (_, over, error) => expect(problem(over)).toEqual(error))

  it('names every empty field, the topmost first', () => {
    expect(problem({ first_name: null, last_name: null, grade: null, accept_terms: null })).toEqual({
      key: REQUIRED,
      field: 'first_name',
      more: [
        { key: REQUIRED, field: 'last_name' },
        { key: REQUIRED, field: 'grade' },
        { key: CONSENT, field: 'accept_terms' },
      ],
    })
  })

  it('has no use for a file in the place of a name', () => {
    const form = formData({ ...profile, first_name: null })
    form.append('first_name', new File(['x'], 'x.txt'))
    expect(LaunchProfileInput.safeParse(launchProfileForm(form)).success).toBe(false)
  })

  it.each([
    { first_name: 'Аружан', last_name: 'Сейтқали' },
    { first_name: "Д'Артаньян", last_name: 'Ли-«Ким» & Co;=,%' },
    { first_name: 'Ә'.repeat(60), last_name: 'Ү'.repeat(60) },
  ])('writes a cookie that the callback of P2 reads back: $first_name', (names) => {
    const { first_name, last_name, grade } = parse(names).data!
    const cookie = {
      slug: 'binom',
      first_name,
      last_name,
      grade,
      locale: 'kk' as const,
      privacy_version: PRIVACY_VERSION,
    }
    const written = encodeLaunchCookie(cookie)
    expect(decodeLaunchCookie(written)).toEqual({ ...cookie, ...names, grade: 9 })
    expect(written).toMatch(/^[\w-]+$/) // nothing a cookie would have to escape
    expect(written.length).toBeLessThan(1000)
  })
})

it.each([
  ['binom', true],
  ['launch-2026', true],
  ['b', false],
  ['Binom', false],
  ['../admin', false],
  ['бином', false],
  ['a'.repeat(41), false],
])('launchSlug: %s', (slug, ok) => expect(launchSlug.safeParse(slug).success).toBe(ok))

describe('a campaign (docs/04 §7.2)', () => {
  const form = {
    slug: 'binom',
    school_id: SCHOOL,
    title: 'Запуск в BINOM',
    'prize_label.ru': '1 позиция: выпечка + сок',
    'prize_label.kk': '1 позиция: тоқаш + шырын',
    'prize_label.en': '1 item: pastry + juice',
    'redeem_location.ru': 'Буфет, 1 этаж',
    'redeem_location.kk': '',
    'redeem_location.en': ' ',
    registration_starts_at: '2026-12-28T08:00',
    registration_ends_at: '2026-12-28T14:00',
    redeem_starts_at: '2026-12-28T08:00',
    redeem_ends_at: '2026-12-28T15:30',
    max_coupons: '285',
    eligible_roles: ['student'],
    initiative_id: '',
  }
  const read = (over: Record<string, string | string[] | null> = {}) =>
    campaignSchema.safeParse(campaignForm(formData({ ...form, ...over })))
  const problem = (over: Record<string, string | string[] | null>) => {
    const parsed = read(over)
    return parsed.success ? null : formError(parsed.error)
  }
  const INVALID = 'errors.invalid_input'
  const SLUG = 'admin.schools.slugHint'
  const SCHOOL_MISSING = 'teacher.school.chooseMissing'
  const TITLE = 'volunteer.form.errors.title'
  const RUSSIAN = 'launch.admin.errRussian'
  const DATE = 'hackathons.builder.errDate'
  const WINDOW = 'launch.admin.errWindow'
  const STOCK = 'launch.admin.errStock'

  it('becomes the columns of the row, the times on the clock of Almaty', () => {
    expect(read().data).toEqual({
      slug: 'binom',
      school_id: SCHOOL,
      title: 'Запуск в BINOM',
      prize_label: { ru: '1 позиция: выпечка + сок', kk: '1 позиция: тоқаш + шырын', en: '1 item: pastry + juice' },
      redeem_location: { ru: 'Буфет, 1 этаж' }, // an empty language is left out: the readers fall back to Russian
      registration_starts_at: '2026-12-28T08:00:00+05:00',
      registration_ends_at: '2026-12-28T14:00:00+05:00',
      redeem_starts_at: '2026-12-28T08:00:00+05:00',
      redeem_ends_at: '2026-12-28T15:30:00+05:00',
      max_coupons: 285,
      eligible_roles: ['student'],
      require_telegram: false,
      initiative_id: null,
    })
    type Row = NonNullable<ReturnType<typeof read>['data']>
    expectTypeOf<Row>().toExtend<Database['public']['Tables']['campaigns']['Insert']>()
  })

  it('takes a date and a time from two fields that share a name', () => {
    const at = ['2026-12-28', '09:15']
    expect(read({ registration_starts_at: at }).data?.registration_starts_at).toBe('2026-12-28T09:15:00+05:00')
    const missing = { key: DATE, field: 'registration_starts_at' }
    expect(problem({ registration_starts_at: ['2026-12-28', ''] })).toEqual(missing)
    expect(problem({ registration_starts_at: ['', '09:15'] })).toEqual(missing)
  })

  it('reads the switches', () => {
    expect(
      read({ eligible_roles: ['teacher', 'student'], require_telegram: 'on', initiative_id: ID }).data,
    ).toMatchObject({ eligible_roles: ['student', 'teacher'], require_telegram: true, initiative_id: ID })
    expect(read({ eligible_roles: null }).data?.eligible_roles).toEqual(['student'])
  })

  it.each<[string, Record<string, string | string[] | null>, string, string]>([
    ['a slug with capitals', { slug: 'Binom' }, 'slug', SLUG],
    ['a slug in Cyrillic', { slug: 'бином' }, 'slug', SLUG],
    ['no school', { school_id: '' }, 'school_id', SCHOOL_MISSING],
    ['a title of two letters', { title: ' аб ' }, 'title', TITLE],
    ['a title of 121 letters', { title: 'а'.repeat(121) }, 'title', TITLE],
    ['no item', { 'prize_label.ru': ' ' }, 'prize_label.ru', RUSSIAN],
    ['a long item in Russian', { 'prize_label.ru': 'а'.repeat(81) }, 'prize_label.ru', RUSSIAN],
    ['a long item', { 'prize_label.kk': 'ә'.repeat(81) }, 'prize_label.kk', INVALID],
    ['no place', { 'redeem_location.ru': null }, 'redeem_location.ru', RUSSIAN],
    ['no first day', { registration_starts_at: '' }, 'registration_starts_at', DATE],
    ['a day no month has', { redeem_starts_at: '2026-02-31T08:00' }, 'redeem_starts_at', DATE],
    ['an end at the start', { registration_ends_at: '2026-12-28T08:00' }, 'registration_ends_at', WINDOW],
    ['an end before the start', { redeem_ends_at: '2026-12-27T15:30' }, 'redeem_ends_at', WINDOW],
    ['no end', { redeem_ends_at: '' }, 'redeem_ends_at', DATE],
    ['a start in words, without blaming the end', { redeem_starts_at: 'today' }, 'redeem_starts_at', DATE],
    ['no stock', { max_coupons: '' }, 'max_coupons', STOCK],
    ['a stock of nothing', { max_coupons: '0' }, 'max_coupons', STOCK],
    ['half a coupon', { max_coupons: '2.5' }, 'max_coupons', STOCK],
    ['more than anybody has', { max_coupons: '100001' }, 'max_coupons', STOCK],
    ['a role that is none of the two', { eligible_roles: ['student', 'admin'] }, 'eligible_roles', INVALID],
    ['an initiative that is no id', { initiative_id: 'x' }, 'initiative_id', INVALID],
  ])('refuses %s', (_, over, field, key) => expect(problem(over)).toEqual({ key, field }))

  it('names everything that is wrong at once', () => {
    expect(problem({ slug: '', title: '', redeem_ends_at: '2026-12-01T00:00', max_coupons: 'many' })).toEqual({
      key: SLUG,
      field: 'slug',
      more: [
        { key: TITLE, field: 'title' },
        { key: WINDOW, field: 'redeem_ends_at' },
        { key: STOCK, field: 'max_coupons' },
      ],
    })
  })

  it.each([
    [SLUG, 40], // launchSlug
    [TITLE, CAMPAIGN_TITLE.min],
    [TITLE, CAMPAIGN_TITLE.max],
    [RUSSIAN, CAMPAIGN_LABEL_MAX],
    [STOCK, COUPONS_MAX],
  ])('%s names the limit that is checked: %i', (key, limit) => {
    // Some of these texts belong to other forms, which may change their limit.
    const text = key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown>)[part], ru)
    expect(String(text).replace(/(?<=\d)\s(?=\d)/g, '')).toMatch(new RegExp(`(?<!\\d)${limit}(?!\\d)`))
  })

  it('keeps slug and school out of an edit', () => {
    const edited = campaignUpdateSchema.safeParse(campaignForm(formData({ ...form, slug: '', school_id: '' }))).data!
    expect(edited).toMatchObject({ title: 'Запуск в BINOM', max_coupons: 285 })
    expect(Object.keys(edited)).not.toEqual(expect.arrayContaining(['slug']))
    expect(Object.keys(edited)).not.toEqual(expect.arrayContaining(['school_id']))
    expect(campaignUpdateSchema.safeParse(campaignForm(formData({ ...form, title: '' }))).success).toBe(false)
  })

  it('writes only columns that a client may write', () => {
    const written = Object.keys(read().data!)
    for (const column of [
      'mode',
      'status',
      'live_since',
      'issuance_paused',
      'issued_count',
      'redeemed_count',
      'created_by',
    ])
      expect(written).not.toContain(column)
  })
})

describe('running a campaign', () => {
  it('switchSchema: one switch at least, and never back to a draft', () => {
    expect(switchSchema.safeParse({ campaignId: ID, status: 'live' }).success).toBe(true)
    expect(switchSchema.safeParse({ campaignId: ID, issuancePaused: false }).success).toBe(true)
    expect(switchSchema.safeParse({ campaignId: ID, status: 'closed', issuancePaused: true }).success).toBe(true)
    expect(switchSchema.safeParse({ campaignId: ID }).success).toBe(false)
    expect(switchSchema.safeParse({ campaignId: ID, status: 'draft' }).success).toBe(false)
    expect(switchSchema.safeParse({ campaignId: 'launch', status: 'live' }).success).toBe(false)
  })

  it('takes ids and modes, nothing else', () => {
    expect(coordinatorSchema.safeParse({ campaignId: ID, userId: SCHOOL }).success).toBe(true)
    expect(coordinatorSchema.safeParse({ campaignId: ID, userId: '' }).success).toBe(false)
    expect(revokeCoordinatorSchema.safeParse({ grantId: ID }).success).toBe(true)
    expect(campaignIdSchema.safeParse({ campaignId: ID }).success).toBe(true)
    expect(modeSchema.safeParse({ campaignId: ID, mode: 'live' }).success).toBe(true)
    expect(modeSchema.safeParse({ campaignId: ID, mode: 'draft' }).success).toBe(false)
  })

  const query = (text: string) => findSchema.safeParse({ campaignId: ID, query: text }).data?.query
  it.each([
    ['a name', ' Аружан ', 'Аружан'],
    ['a name of letters that Latin has too', 'Вера', 'Вера'],
    ['a name and a surname', 'Анна  Ким', 'Анна Ким'],
    ['the start of an address', 'aru2010@', 'aru2010@'],
    ['an address with a dot', 'aru.s2010', 'aru.s2010'],
    ['a code', '7K2F-9QX3', '7K2F-9QX3'],
    ['a code from a Russian keyboard', '7К2F-9QХ3', '7K2F-9QX3'],
    ['the start of a code from a Russian keyboard', '7к2', '7K2'],
    ['a code without a digit from two keyboards', 'svнz-qкjр', 'SVHZ-QKJP'],
    ['two names in two alphabets', 'Anna Ким', 'Anna Ким'],
    ['a name with a number', 'Айгерим 9', 'Айгерим 9'],
  ])('findSchema reads %s', (_, typed, sent) => expect(query(typed)).toBe(sent))

  it('findSchema: 3 to 60 characters', () => {
    expect(query('Ар')).toBeUndefined()
    expect(query(' А ')).toBeUndefined()
    expect(query('а'.repeat(60))).toHaveLength(60)
    expect(query('а'.repeat(61))).toBeUndefined()
  })

  const cancel = (input: object) => voidSchema.safeParse({ couponId: ID, reinstate: false, ...input })
  it('voidSchema asks for a reason, except for taking it back', () => {
    expect(cancel({ reason: '  Дубликат   аккаунта ' }).data).toEqual({
      couponId: ID,
      reason: 'Дубликат аккаунта',
      reinstate: false,
    })
    for (const reason of [undefined, '', '  ', 'аб', ' а '])
      expect(formError(cancel({ reason }).error!)).toEqual({ key: 'errors.reason_required', field: 'reason' })
    expect(formError(cancel({ reason: 'а'.repeat(301) }).error!)).toEqual({
      key: 'errors.invalid_input',
      field: 'reason',
    })
    expect(cancel({ reinstate: true }).data).toEqual({ couponId: ID, reason: undefined, reinstate: true })
  })
})

describe('telemetry', () => {
  it('timingSchema takes any whole number: the clock of the phone may have been moved', () => {
    for (const ms of [27_400, 0, -3_600_000, 7_200_000])
      expect(timingSchema.safeParse({ couponId: ID, ms, src: 'screen' }).success).toBe(true)
    for (const ms of [27.4, Number.NaN, '27400', null, 1_798_000_000_000])
      // the last one: a clock that began in 1970
      expect(timingSchema.safeParse({ couponId: ID, ms, src: 'screen' }).success).toBe(false)
    expect(timingSchema.safeParse({ couponId: ID, ms: 1, src: 'https://t.me/x' }).success).toBe(false)
  })

  it('scanEventSchema has no room for a token, a code or a name', () => {
    const event = { result: 'redeemed', redeemedByMe: true, latencyMs: 412 }
    expect(scanEventSchema.safeParse(event).success).toBe(true)
    expect(scanEventSchema.parse({ ...event, token: 'x', holder: 'Аружан' })).toEqual(event)
    expect(scanEventSchema.safeParse({ ...event, latencyMs: 60_001 }).success).toBe(false)
    expect(scanEventSchema.safeParse({ ...event, latencyMs: -1 }).success).toBe(false)
    expect(scanEventSchema.safeParse({ ...event, result: 'green' }).success).toBe(false)
  })
})
