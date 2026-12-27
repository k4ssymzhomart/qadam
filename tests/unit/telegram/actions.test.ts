// @vitest-environment node
import { Api } from 'grammy'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockDb, refused } from '../teams/mock-db'
import { BLOCKED, FAKE_TOKEN, logs, record, refusal, withBot, type Call, type Reply } from './telegram'

// Linking, preferences and «Получить купон в Telegram» (P7 §5.5): what reaches the database, what comes back.
const me = '22222222-2222-4222-8222-222222222222'
const viewer = { id: me, role: 'student', locale: 'ru' }
const refresh = vi.fn()
let own: ReturnType<typeof mockDb>
let admin: ReturnType<typeof mockDb>
let api: Api
vi.mock('next/cache', () => ({ refresh: () => refresh() }))
vi.mock('@/lib/auth/viewer', () => ({ requireViewer: async () => viewer }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => own.client }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin.client }))
vi.mock('@/features/telegram/api', () => ({ telegramApi: () => api }))

const a = await import('@/features/telegram/actions')
const { getNotificationPrefs, getTelegramState } = await import('@/features/telegram/queries')

const no = (key: string) => ({ ok: false, error: { key: `errors.${key}` } })
beforeEach(() => {
  own = mockDb()
  admin = mockDb()
  refresh.mockClear()
  withBot()
})
afterEach(() => vi.unstubAllEnvs())

describe('«Связать Telegram»', () => {
  const token = 'Abc123_-Abc123_-Abc123_-Abc123_-'
  it('gives the address of the bot with a fresh token, as a link and as a QR code, for ten minutes', async () => {
    own.rpc.mockReturnValue({ data: token })
    const result = await a.startTelegramLink()
    if (!result.ok) throw new Error('refused')
    expect(own.rpc).toHaveBeenCalledWith('create_telegram_link_token', undefined)
    expect(result.data.url).toBe(`https://t.me/qadam_test_bot?start=${token}`)
    expect(result.data.qrSvg).toMatch(/^<svg[\s\S]+<\/svg>/)
    const minutes = (Date.parse(result.data.expiresAt) - Date.now()) / 60_000
    expect(minutes).toBeGreaterThan(9.9)
    expect(minutes).toBeLessThanOrEqual(10)
  })
  it('without a bot no token is made', async () => {
    withBot({ info: '' })
    expect(await a.startTelegramLink()).toEqual(no('telegram_unavailable'))
    expect(own.rpc).not.toHaveBeenCalled()
  })
  it('too many tries', async () => {
    const log = logs()
    own.rpc.mockReturnValue(refused('rate_limited'))
    expect(await a.startTelegramLink()).toMatchObject({ ok: false, error: { key: 'errors.rate_limited' } })
    expect(log()).toContain('telegram.start')
  })
  it('the page that waits hears about it once, and only then reads itself again', async () => {
    expect(await a.checkTelegramLink()).toEqual({ ok: true, data: null })
    expect(refresh).not.toHaveBeenCalled()
    own.answer.mockReturnValue({ data: { username: 'aru' } })
    expect(await a.checkTelegramLink()).toEqual({ ok: true, data: { username: 'aru' } })
    expect(refresh).toHaveBeenCalledOnce()
    for (const query of own.queries) expect(query).toMatchObject({ table: 'telegram_links', filters: { user_id: me } })
  })
  it('«Отвязать» takes away the own link and no other', async () => {
    expect(await a.unlinkTelegram()).toEqual({ ok: true, data: undefined })
    expect(own.writes()).toEqual([
      { table: 'telegram_links', op: 'delete', values: undefined, filters: { user_id: me } },
    ])
    expect(refresh).toHaveBeenCalledOnce()
  })
})

describe('the preferences', () => {
  it('saves both values together, each kind once', async () => {
    own.answer.mockReturnValue({ data: { user_id: me } })
    const muted = ['digest.weekly', 'digest.weekly', 'team.recruiting']
    expect(await a.saveNotificationPrefs({ telegram: true, muted })).toMatchObject({ ok: true })
    expect(own.writes()).toEqual([
      {
        table: 'profile_private',
        op: 'update',
        values: { notification_prefs: { telegram: true, telegram_muted: ['digest.weekly', 'team.recruiting'] } },
        filters: { user_id: me },
      },
    ])
  })
  it('refuses what has no switch and what is no kind at all', async () => {
    const wrong = [
      undefined,
      {},
      { telegram: true },
      { telegram: 'no', muted: [] },
      { telegram: true, muted: ['coupon.issued'] },
      { telegram: true, muted: ['report.new'] },
      { telegram: true, muted: ['nonsense'] },
      { telegram: true, muted: Array(500).fill('digest.weekly') },
    ]
    for (const input of wrong) expect(await a.saveNotificationPrefs(input)).toEqual(no('invalid_input'))
    expect(own.queries).toEqual([])
  })
  it('reads them back; everything is on for somebody who never touched them', async () => {
    const read = async (notification_prefs: unknown) => {
      own.answer.mockReturnValue({ data: { notification_prefs } })
      return getNotificationPrefs(viewer as never)
    }
    const on = { telegram: true, muted: [] }
    for (const prefs of [undefined, null, {}, { telegram: true }, { telegram_muted: 'x' }])
      expect(await read(prefs)).toEqual(on)
    expect(await read({ telegram: false, telegram_muted: ['digest.weekly', 'gone.kind', 7] })).toEqual({
      telegram: false,
      muted: ['digest.weekly'],
    })
  })
})

describe('what a page knows about the link', () => {
  it('nothing is asked where there is no bot', async () => {
    withBot({ info: '' })
    expect(await getTelegramState(viewer as never)).toEqual({ bot: null, link: null })
    expect(own.queries).toEqual([])
  })
  it('linked, stopped, not linked; never an id of Telegram', async () => {
    const bot = { username: 'qadam_test_bot' }
    expect(await getTelegramState({ ...viewer } as never)).toEqual({ bot, link: null })
    own.answer.mockReturnValue({ data: { username: null, is_blocked: true } })
    expect(await getTelegramState({ ...viewer } as never)).toEqual({ bot, link: { username: null, blocked: true } })
    expect(own.queries[0]).toMatchObject({ columns: 'username, is_blocked', filters: { user_id: me } })
  })
})

describe('«Получить купон в Telegram»', () => {
  const coupon = {
    token: 't'.repeat(43),
    short_code: 'K7MP42QX',
    status: 'active',
    is_test: false,
    redeemed_at: null as string | null,
    campaigns: {
      slug: 'launch',
      status: 'live',
      prize_label: { ru: 'Пирожок' },
      redeem_location: { ru: 'Буфет' },
      registration_starts_at: '2020-01-01T00:00:00Z',
      registration_ends_at: '2090-01-01T00:00:00Z',
      redeem_ends_at: '2090-01-01T00:00:00Z',
      issuance_paused: false,
      max_coupons: 250,
      issued_count: 1,
    },
  }
  let calls: Call[]
  function given(rows: { link?: object | null; coupon?: object | null }, answer?: () => Reply) {
    own.answer.mockImplementation(({ table }) => ({
      data: table === 'telegram_links' ? (rows.link ?? null) : (rows.coupon ?? null),
    }))
    api = new Api(FAKE_TOKEN)
    calls = record(api, answer)
  }
  const link = { chat_id: 77 }
  const send = () => a.sendCouponToTelegram({ slug: 'launch' })

  it('the photo goes to the chat of the link; the coupon is read with the person’s own rights', async () => {
    given({ link, coupon })
    expect(await send()).toEqual({ ok: true, data: { state: 'active' } })
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      method: 'sendPhoto',
      payload: { chat_id: 77, caption: 'Пирожок\nКод: K7MP-42QX\nГде: Буфет' },
    })
    expect(own.queries.map(({ table, filters }) => [table, filters])).toEqual([
      ['telegram_links', { user_id: me }],
      ['coupons', { user_id: me, 'campaigns.slug': 'launch' }],
    ])
    expect(admin.queries).toEqual([])
  })
  it('a used coupon is answered in words, and the page hears which', async () => {
    given({ link, coupon: { ...coupon, status: 'redeemed', redeemed_at: '2026-12-19T05:00:00Z' } })
    expect(await send()).toEqual({ ok: true, data: { state: 'redeemed' } })
    expect(calls[0]!.payload.text).toBe('Купон уже использован: 19 дек., 10:00.')
  })
  it('not linked, no coupon, no bot, a wrong slug: nothing is sent', async () => {
    given({ coupon })
    expect(await send()).toEqual(no('telegram_not_linked'))
    given({ link })
    expect(await send()).toEqual(no('coupon_not_found'))
    withBot({ token: '' })
    expect(await send()).toEqual(no('telegram_unavailable'))
    for (const input of [undefined, {}, { slug: '' }, { slug: '../x' }, { slug: 7 }])
      expect(await a.sendCouponToTelegram(input)).toEqual(no('invalid_input'))
    expect(calls).toEqual([])
  })
  it('the bot was stopped: the link says so from now on', async () => {
    const log = logs()
    given({ link, coupon }, () => BLOCKED)
    expect(await send()).toEqual(no('telegram_blocked'))
    expect(admin.writes()).toEqual([
      {
        table: 'telegram_links',
        op: 'update',
        values: { is_blocked: true },
        filters: { user_id: me, chat_id: 77 },
      },
    ])
    expect(log()).not.toMatch(/K7MP|tttt|77/)
  })
  it('Telegram has no time', async () => {
    logs()
    given({ link, coupon }, () => refusal(429, 'Too Many Requests', { retry_after: 60 }))
    expect(await send()).toEqual(no('telegram_unavailable'))
    expect(admin.queries).toEqual([])
  })
})
