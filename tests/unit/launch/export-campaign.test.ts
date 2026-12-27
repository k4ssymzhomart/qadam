// @vitest-environment node
// The CSV of a campaign (prompt P6 §5.7): who gets it, and that it names nobody but the coordinator.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Viewer } from '@/lib/auth/viewer'
import { mockDb, refused, type Answer } from '../export/mock-db'
import { admin, committee, FORMULA, schoolAdmin, student, teacher, wordsIn } from '../export/people'

const world = vi.hoisted(() => ({ viewer: null as unknown, db: null as unknown, locale: 'ru' }))
vi.mock('@/lib/auth/viewer', () => ({ getViewer: async () => world.viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => world.db, createLetterClient: () => world.db }))
vi.mock('next-intl/server', () => ({
  getLocale: async () => world.locale,
  getTranslations: async ({ locale }: { locale: 'ru' | 'kk' | 'en' }) => wordsIn(locale).t,
}))
const { GET } = await import('@/app/api/export/campaigns/[slug]/route')

const TOKEN = 'k3JxN0secretsecret0x'
/** `staff_export_campaign` as it is, and what a mistake in it could add one day */
const coupon = {
  short_code: 'K7MP42QX',
  status: 'redeemed',
  is_test: false,
  issued_at: '2026-12-28T06:02:31.123+00:00',
  redeemed_at: '2026-12-28T19:00:05+00:00', // midnight has passed in Almaty
  coordinator: FORMULA,
  holder_grade: 9,
  entry_source: 'poster',
  time_to_coupon_ms: 24_600,
  token: TOKEN,
  first_name: 'Аружан',
  email: 'aruzhan.s@example.test',
}
const unknown = {
  ...coupon,
  status: 'void',
  is_test: true,
  redeemed_at: null,
  coordinator: null,
  holder_grade: null,
  entry_source: null,
  time_to_coupon_ms: null,
}

function given(campaigns: Answer, rows: Answer = { data: [coupon, unknown] }) {
  const db = mockDb(({ from }) => (from === 'campaigns' ? campaigns : rows))
  world.db = db.client
  return db
}
const ask = (query = '?format=csv', slug = 'binom') =>
  GET(new Request(`https://example.test/api/export/campaigns/${slug}${query}`), { params: Promise.resolve({ slug }) })
const OURS: Answer = { data: { id: 'campaign-1', school_id: 'school-1' } }

const log = vi.spyOn(console, 'error')
beforeEach(() => {
  vi.clearAllMocks()
  log.mockImplementation(() => {})
  world.viewer = admin
  world.locale = 'ru'
  given(OURS)
})
afterEach(() => expect(JSON.stringify(log.mock.calls)).not.toMatch(/Аружан|example\.test/))

describe('who gets the file', () => {
  it.each<[string, Viewer | null, number, string]>([
    ['nobody without an account', null, 401, 'not_authenticated'],
    ['not a student', student, 403, 'forbidden'],
    ['not a teacher', teacher, 403, 'forbidden'],
    ['not a committee', committee, 403, 'forbidden'],
  ])('%s, and nothing is read', async (_, viewer, status, key) => {
    world.viewer = viewer
    const db = given(OURS)
    const response = await ask()
    expect([response.status, await response.json()]).toEqual([status, { error: `errors.${key}` }])
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(db.asked).toEqual([])
  })

  it.each<[string, Viewer, Answer, number, string]>([
    ['another school', { ...schoolAdmin, schoolId: 'school-2' }, OURS, 403, 'forbidden'],
    ['no such campaign', schoolAdmin, { data: null }, 404, 'campaign_not_found'],
  ])('%s: no coupon is read, so no audit row is written either', async (_, viewer, campaigns, status, key) => {
    world.viewer = viewer
    const db = given(campaigns)
    const response = await ask()
    expect([response.status, await response.json()]).toEqual([status, { error: `errors.${key}` }])
    expect(db.names()).toEqual(['campaigns'])
  })

  it.each(['', '?format=xlsx', '?format=pdf'])('only as CSV: «%s» is a 400', async (query) => {
    expect((await ask(query)).status).toBe(400)
  })

  it('the school admin of the campaign does', async () => {
    world.viewer = schoolAdmin
    expect((await ask()).status).toBe(200)
  })
})

describe('what is in it', () => {
  it('a line for each coupon, with the clock of Almaty', async () => {
    const response = await ask()
    expect(response.headers.get('Content-Type')).toBe('text/csv; charset=utf-8')
    expect(response.headers.get('Content-Disposition')).toContain('filename="campaign-binom.csv"')
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    const text = Buffer.from(await response.arrayBuffer()).toString('utf8')
    const [head, first, second, ...rest] = text.replace(/^\ufeff/, '').split('\r\n')
    expect(head).toBe('Код,Статус,Режим,Выдан,Погашен,Волонтёр-координатор,Класс,Откуда пришли,"От QR до купона, с"')
    expect(first).toMatch(/^K7MP-42QX,Погашен,Боевой режим,2026-12-28 11:02:31,2026-12-29 00:00:05,/)
    expect(first).toMatch(/,9,[^,]+,25$/)
    expect(second).toMatch(/^K7MP-42QX,[^,]+,Тестовый режим,2026-12-28 11:02:31,,,,Неизвестно,$/)
    expect(rest).toEqual([])
    // A name that a spreadsheet would run
    expect(first).toContain(`"'=HYPERLINK(""https://evil.test"",""Открыть"")"`)
    for (const secret of [TOKEN, 'Аружан', 'aruzhan']) expect(text).not.toContain(secret)
  })

  it.each(['kk', 'en'])('in the language of the reader: %s', async (locale) => {
    world.locale = locale
    const text = await (await ask()).text()
    expect(text).not.toContain('Погашен')
    expect(text).not.toMatch(/launch\.|export\.|common\./) // a key without words
  })

  it('a failure tells the reader nothing and the log a code', async () => {
    given(OURS, refused('row of Аружан', '57014'))
    const response = await ask()
    expect([response.status, await response.json()]).toEqual([500, { error: 'errors.generic' }])
    expect(log.mock.calls).toEqual([[{ scope: 'launch.export', code: '57014' }]])
  })
})
