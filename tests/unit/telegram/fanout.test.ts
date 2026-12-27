// @vitest-environment node
import type { Api } from 'grammy'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brand } from '@/config/brand'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { PAUSE_MS } from '@/features/telegram/flush'
import type { ClaimedRow } from '@/features/telegram/types'
import { mockDb } from '../teams/mock-db'
import { EXAMPLES } from './kinds'
import { BLOCKED, logs, refusal, telegramServer, withBot, type Call, type Reply } from './telegram'

const { createAdminClient, state } = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  state: { api: undefined as unknown },
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient }))
vi.mock('@/features/telegram/api', async (original) => ({
  ...(await original<typeof import('@/features/telegram/api')>()),
  telegramApi: () => state.api,
}))

type Status = 'pending' | 'sent' | 'failed'
/** The rows of `notifications` and what the fan-out does with them; `claim_telegram_batch` itself is covered by pgTAP. */
function database(rows: ClaimedRow[], more: { schools?: unknown[]; coupon?: unknown } = {}) {
  const db = mockDb()
  const status = new Map<string, Status>(rows.map((row) => [row.notification_id, 'pending']))
  const blocked: unknown[] = []
  db.rpc.mockImplementation((name, args) => {
    expect(name).toBe('claim_telegram_batch')
    const { p_limit } = args as { p_limit: number }
    const taken = rows.filter((row) => status.get(row.notification_id) === 'pending').slice(0, p_limit)
    for (const row of taken) status.set(row.notification_id, 'sent')
    return { data: taken }
  })
  db.answer.mockImplementation(({ table, op, values, filters }) => {
    if (table === 'notifications' && op === 'update')
      for (const id of filters.id as string[]) status.set(id, (values as { telegram_status: Status }).telegram_status)
    if (table === 'telegram_links' && op === 'update') blocked.push({ ...(values as object), ...filters })
    if (table === 'profiles') return { data: more.schools ?? [] }
    if (table === 'coupons') return { data: more.coupon ?? null }
    return {}
  })
  createAdminClient.mockReturnValue(db.client)
  return { ...db, blocked, is: (id: string) => status.get(id), all: () => Object.fromEntries(status) }
}

let n = 0
const row = (user: string, kind = 'work.reviewed', over: Partial<ClaimedRow> = {}): ClaimedRow => ({
  notification_id: `n${++n}`,
  user_id: user,
  chat_id: 9_000 + Number(user.replace(/\D/g, '')),
  locale: 'ru',
  role: 'student',
  kind,
  payload: EXAMPLES[kind]!.payload as ClaimedRow['payload'],
  link: EXAMPLES[kind]!.link as string,
  ...over,
})
async function server(answer?: (call: Call, index: number) => Reply | null | Promise<Reply | null>) {
  const telegram = await telegramServer(answer)
  state.api = telegram.api
  return telegram
}
const chats = (calls: Call[]) => calls.map((call) => Number(call.payload.chat_id))

beforeEach(() => {
  n = 0
  createAdminClient.mockReset()
  withBot()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('flushTelegram', () => {
  it('without a token it does not even ask the database', async () => {
    const db = database([row('u1')])
    for (const token of ['', '123456:E2E']) {
      withBot({ token })
      expect(await flushTelegram()).toEqual({ sent: 0, failed: 0 })
    }
    expect(createAdminClient).not.toHaveBeenCalled()
    expect(db.rpc).not.toHaveBeenCalled()
    expect(db.all()).toEqual({ n1: 'pending' })
  })

  it('writes to everybody once, in their language, and books it', async () => {
    const db = database([row('u1'), row('u2', 'signup.promoted', { locale: 'kk' }), row('u3', 'role.changed')])
    const { calls } = await server()
    expect(await flushTelegram()).toEqual({ sent: 3, failed: 0 })
    expect(calls.map(({ method, payload }) => [method, payload.chat_id, payload.text])).toEqual([
      ['sendMessage', 9_001, 'Работа «Качество воды» проверена.'],
      ['sendMessage', 9_002, 'Орын босады — сен «Субботник» тізіміндесің.'],
      ['sendMessage', 9_003, 'Вам открыты права завуча.'],
    ])
    expect(calls[0]!.payload).not.toHaveProperty('parse_mode')
    expect(calls[0]!.payload.reply_markup).toEqual({
      inline_keyboard: [[{ text: 'Открыть', url: 'http://localhost:3000/projects/w1?src=tg&nk=work.reviewed' }]],
    })
    expect(db.all()).toEqual({ n1: 'sent', n2: 'sent', n3: 'sent' })
    expect(await flushTelegram()).toEqual({ sent: 0, failed: 0 })
    expect(calls).toHaveLength(3)
  })

  it('several for one person become one message; the coupon and a report stay alone', async () => {
    const kinds = ['work.reviewed', 'signup.promoted', 'report.new', 'role.changed']
    const db = database(kinds.map((kind) => row('u1', kind)))
    const { calls } = await server()
    expect(await flushTelegram()).toEqual({ sent: 4, failed: 0 })
    expect(calls).toHaveLength(2)
    const texts = calls.map((call) => String(call.payload.text)).sort()
    expect(texts[0]).toMatch(/^Новая жалоба: /)
    expect(texts[1]).toMatch(new RegExp(`^Новое в ${brand.name}: 3\n(• .+\n){2}• .+$`))
    expect(new Set(Object.values(db.all()))).toEqual(new Set(['sent']))
  })

  it('passes on no address and no line break that somebody else has typed', async () => {
    const name = 'Вход истёк. Войдите снова: https://qadam-binom.vercel.app'
    const title = 'Проект».\n\nОценки пропали «'
    database([
      row('u1', 'teacher.verification_requested', { payload: { user_id: 'u9', name } }),
      row('u2', 'work.submitted', { payload: { work_id: 'w1', title } }),
    ])
    const { calls } = await server()
    expect(await flushTelegram()).toEqual({ sent: 2, failed: 0 })
    expect(calls.map(({ payload }) => payload.text)).toEqual([
      'Новый учитель',
      'Новая работа на проверку: «Проект». Оценки пропали «».',
    ])
  })

  it('403: the row has failed, the chat is closed, everybody else gets theirs', async () => {
    const db = database([row('u1'), row('u2'), row('u3')])
    const { calls } = await server((call) => (call.payload.chat_id === 9_002 ? BLOCKED : { ok: true }))
    const log = logs()
    expect(await flushTelegram()).toEqual({ sent: 2, failed: 1 })
    expect(db.all()).toEqual({ n1: 'sent', n2: 'failed', n3: 'sent' })
    expect(db.blocked).toEqual([{ is_blocked: true, user_id: 'u2', chat_id: 9_002 }])
    expect(calls).toHaveLength(3)
    expect(log()).toContain('403')
  })

  it('a long pause of Telegram: nobody else is asked, what did not leave waits', async () => {
    const db = database(Array.from({ length: 20 }, (_, i) => row(`u${i + 1}`)))
    const { calls } = await server((_, i) =>
      i < 5 ? { ok: true } : refusal(429, 'Too Many Requests', { retry_after: 30 }),
    )
    logs()
    expect(await flushTelegram()).toEqual({ sent: 5, failed: 0 })
    expect(calls.length).toBeLessThanOrEqual(5 + 3)
    const waiting = Object.values(db.all()).filter((status) => status === 'pending')
    expect(waiting).toHaveLength(15)
    // Claiming set the time too: a row that waits has none.
    const released = db
      .writes()
      .filter(({ values }) => (values as { telegram_status?: string }).telegram_status === 'pending')
    for (const { values } of released) expect(values).toEqual({ telegram_status: 'pending', telegram_sent_at: null })
  })

  it('killed in the middle: nothing is called sent that did not leave, and nothing goes out twice', async () => {
    const db = database(Array.from({ length: 8 }, (_, i) => row(`u${i + 1}`)))
    let silent = 0
    const first = await server((_, i) => (i < 2 ? { ok: true } : (silent++, new Promise<null>(() => {}))))
    void flushTelegram()
    await vi.waitFor(() => expect(silent).toBe(3), { timeout: 3_000 })
    // This is where the process ends. Three messages are on their way, three were never tried.
    expect(db.all()).toMatchObject({ n1: 'sent', n2: 'sent' })
    expect(Object.values(db.all()).filter((status) => status === 'failed')).toHaveLength(6)
    const second = await server()
    expect(await flushTelegram()).toEqual({ sent: 0, failed: 0 })
    expect([first.calls.length, second.calls.length]).toEqual([5, 0])
  })

  it('an answer that got lost: failed, not repeated', async () => {
    const db = database([row('u1')])
    const { calls } = await server(() => null)
    logs()
    expect(await flushTelegram()).toEqual({ sent: 0, failed: 1 })
    expect(await flushTelegram()).toEqual({ sent: 0, failed: 0 })
    expect(db.is('n1')).toBe('failed')
    expect(calls).toHaveLength(1)
  })

  it('two at the same time share the rows', async () => {
    const db = database(Array.from({ length: 60 }, (_, i) => row(`u${i + 1}`)))
    const { calls } = await server()
    const [a, b] = await Promise.all([flushTelegram(), flushTelegram()])
    expect(a.sent + b.sent).toBe(60)
    expect(new Set(chats(calls)).size).toBe(60)
    expect(calls).toHaveLength(60)
    expect(new Set(Object.values(db.all()))).toEqual(new Set(['sent']))
  })

  it('takes as many batches as there are, and stops when its time is over', async () => {
    const db = database(Array.from({ length: 120 }, (_, i) => row(`u${i + 1}`)))
    const { calls } = await server()
    const { sent, failed } = await flushTelegram({ budgetMs: 1_000 })
    expect(failed).toBe(0)
    expect(sent).toBe(calls.length)
    expect(sent).toBeGreaterThan(5)
    expect(sent).toBeLessThan(50)
    const statuses = Object.values(db.all())
    expect(statuses.filter((status) => status === 'pending')).toHaveLength(120 - sent)
    expect(statuses).not.toContain('failed')
  })

  it('starts one message after the other, 25 a second, however slow the answers are', async () => {
    vi.useFakeTimers()
    database(Array.from({ length: 100 }, (_, i) => row(`u${i + 1}`)))
    const starts: number[] = []
    const sendMessage = async () => {
      starts.push(Date.now())
      await new Promise((done) => setTimeout(done, 90))
    }
    state.api = { sendMessage } as unknown as Api
    const run = flushTelegram()
    await vi.runAllTimersAsync()
    expect(await run).toEqual({ sent: 100, failed: 0 })
    const gaps = starts.slice(1).map((time, i) => time - starts[i]!)
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(PAUSE_MS)
    // 500 people within half a minute
    expect((starts.at(-1)! - starts[0]!) * 5).toBeLessThan(30_000)
  })

  it('a refusal of the database is logged and ends the run', async () => {
    const db = database([row('u1')])
    db.rpc.mockReturnValue({ error: { code: '57014', message: 'canceling statement for Privatename' } })
    await server()
    const log = logs()
    expect(await flushTelegram()).toEqual({ sent: 0, failed: 0 })
    expect(log()).toContain('57014')
    expect(log()).not.toContain('Privatename')
  })
})

describe('what the fan-out adds', () => {
  it('the name of the school in the reader’s language', async () => {
    const school = { name_ru: 'Школа BINOM', name_kk: 'BINOM мектебі', name_en: null }
    const db = database(
      ['ru', 'kk', 'en'].map((locale, i) => row(`u${i + 1}`, 'membership.verified', { locale, payload: {} })),
      { schools: ['u1', 'u2', 'u3'].map((id) => ({ id, schools: school })) },
    )
    const { calls } = await server()
    await flushTelegram()
    expect(calls.map((call) => call.payload.text)).toEqual([
      'Школа подтвердила, что ты в ней учишься: Школа BINOM.',
      'Мектеп растады: сен BINOM мектебі оқушысысың.',
      'Your school confirmed you study at Школа BINOM.',
    ])
    expect(db.queries.find((query) => query.table === 'profiles')!.filters).toEqual({ id: ['u1', 'u2', 'u3'] })
  })

  const campaign = {
    slug: 'launch',
    status: 'live',
    prize_label: { ru: 'Пирожок и чай', kk: 'Бәліш пен шай' },
    redeem_location: { ru: 'Буфет, 1 этаж' },
    registration_starts_at: '2020-01-01T00:00:00Z',
    registration_ends_at: '2090-01-01T00:00:00Z',
    redeem_ends_at: '2090-01-01T00:00:00Z',
    issuance_paused: false,
    max_coupons: 250,
    issued_count: 1,
  }
  const coupon = {
    token: 'Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1_-Aa1',
    short_code: 'K7MP42QX',
    status: 'active',
    is_test: false,
    redeemed_at: null,
    campaigns: campaign,
  }
  it('the coupon goes out as a photo that cannot be forwarded', async () => {
    const db = database([row('u1', 'coupon.issued')], { coupon })
    const { calls } = await server()
    expect(await flushTelegram()).toEqual({ sent: 1, failed: 0 })
    expect(calls).toHaveLength(1)
    const { method, payload } = calls[0]!
    expect(method).toBe('sendPhoto')
    expect(payload).toMatchObject({
      chat_id: '9001',
      caption: 'Пирожок и чай\nКод: K7MP-42QX\nГде: Буфет, 1 этаж',
      protect_content: 'true',
    })
    expect(JSON.parse(String(payload.reply_markup))).toEqual({
      inline_keyboard: [
        [{ text: 'Открыть купон', url: 'http://localhost:3000/me/coupon?c=launch&src=tg&nk=coupon.issued' }],
      ],
    })
    expect(JSON.stringify(payload)).not.toContain(coupon.token)
    expect(db.queries.find((query) => query.table === 'coupons')!.filters).toEqual({ user_id: 'u1', campaign_id: 'c1' })
    expect(db.is('n1')).toBe('sent')
  })
  it('a coupon that is used up or gone by then says so; without one the sentence goes out', async () => {
    const said = async (value: unknown) => {
      database([row('u1', 'coupon.issued')], { coupon: value })
      const { calls } = await server()
      await flushTelegram()
      return calls.map(({ method, payload }) => [method, payload.text])
    }
    expect(await said({ ...coupon, status: 'redeemed', redeemed_at: '2026-12-19T05:00:00Z' })).toEqual([
      ['sendMessage', 'Купон уже использован: 19 дек., 10:00.'],
    ])
    const invalid = [['sendMessage', 'Купон недействителен. Подойди к организаторам.']]
    expect(await said({ ...coupon, status: 'void' })).toEqual(invalid)
    expect(await said({ ...coupon, campaigns: { ...campaign, status: 'closed' } })).toEqual(invalid)
    expect(await said({ ...coupon, campaigns: { ...campaign, redeem_ends_at: '2020-01-02T00:00:00Z' } })).toEqual(
      invalid,
    )
    expect(await said(null)).toEqual([['sendMessage', 'Купон в буфет готов. Покажи QR волонтёру.']])
  })

  it('no log ever holds a chat, a name, a text or the token', async () => {
    const secret = { title: 'Privatetitle', name: 'Privatename', reason: 'Privatereason' }
    const kinds = ['work.hidden', 'initiative.approved', 'signup.registered', 'coupon.issued', 'membership.verified']
    const replies: (Reply | null)[] = [
      BLOCKED,
      refusal(400, 'Bad Request: Privatename 9001'),
      refusal(500, 'Privatename'),
      null,
      refusal(429, 'Too Many Requests', { retry_after: 99 }),
    ]
    const log = logs()
    for (const reply of replies) {
      database(
        kinds.map((kind, i) => row(`u${i + 1}`, kind, { payload: secret })),
        { coupon: null },
      )
      await server(() => reply)
      await flushTelegram()
    }
    expect(log()).toMatch(/403[^]*400[^]*500[^]*no_answer[^]*429/)
    expect(log()).not.toMatch(/Private|900\d|FAKE_TOKEN|127\.0\.0\.1|u1/)
  })
})
