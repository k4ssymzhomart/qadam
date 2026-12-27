// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TelegramDeps } from '@/features/telegram/commands'
import { FAKE_TOKEN, logs, message, record, withBot, type Call } from './telegram'

const { deps, flush, bots } = vi.hoisted(() => ({
  deps: { userContext: vi.fn() },
  flush: vi.fn(),
  bots: [] as Call[][],
}))
vi.mock('@/features/telegram/deps', () => ({ productionDeps: () => deps as unknown as TelegramDeps }))
vi.mock('@/features/notifications/telegram-fanout', () => ({ flushTelegram: flush }))
vi.mock('@/features/telegram/bot', async (original) => {
  const { createBot } = await original<typeof import('@/features/telegram/bot')>()
  return {
    createBot: (...args: Parameters<typeof createBot>) => {
      const bot = createBot(...args)
      bots.push(record(bot.api))
      return bot
    },
  }
})

const SECRET = 'not-a-real-secret-of-the-webhook'
const post = (body: string, secret?: string) =>
  new Request('https://qadam.test/api/telegram/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(secret !== undefined && { 'x-telegram-bot-api-secret-token': secret }),
    },
    body,
  })
const update = () => JSON.stringify(message('/help'))
/** A fresh server: the route keeps its bot */
const route = async () => (await import('@/app/api/telegram/webhook/route')).POST

beforeEach(() => {
  vi.resetModules()
  bots.length = 0
  deps.userContext.mockReset().mockResolvedValue(null)
  withBot()
  vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', SECRET)
})
afterEach(() => vi.unstubAllEnvs())

describe('POST /api/telegram/webhook', () => {
  it('does not exist without its environment', async () => {
    const POST = await route()
    for (const name of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_BOT_INFO', 'TELEGRAM_WEBHOOK_SECRET']) {
      vi.stubEnv(name, '')
      const response = await POST(post(update(), SECRET))
      expect([response.status, await response.text()], name).toEqual([404, ''])
      withBot()
      vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', SECRET)
    }
    vi.stubEnv('TELEGRAM_BOT_INFO', '{"id":0,"is_bot":true,"first_name":"Qadam","username":"replace_me_bot"}')
    expect((await POST(post(update(), SECRET))).status).toBe(404)
    expect(bots).toEqual([]) // no bot was made, so a build and a laptop need no token
  })
  it('401 for a secret that is missing or wrong, before anything is read', async () => {
    const POST = await route()
    for (const secret of [undefined, '', 'x', SECRET.slice(1), `${SECRET}x`, SECRET.toUpperCase()])
      expect((await POST(post(update(), secret))).status, secret).toBe(401)
    expect(deps.userContext).not.toHaveBeenCalled()
    expect(bots.flat()).toEqual([])
  })
  it('the environment of the browser tests is enough for a webhook that guards itself', async () => {
    withBot({
      token: '123456:E2E',
      info: '{"id":1,"is_bot":true,"first_name":"Qadam","username":"qadam_e2e_bot"}',
    })
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', 'e2e-secret')
    const POST = await route()
    expect((await POST(post(update()))).status).toBe(401)
    expect((await POST(post(update(), 'e2e-secret'))).status).toBe(200)
  })
  it('answers in the chat, quickly, with one bot for all calls, and never flushes', async () => {
    const POST = await route()
    const start = performance.now()
    for (let i = 0; i < 3; i++) expect((await POST(post(update(), SECRET))).status).toBe(200)
    expect(performance.now() - start).toBeLessThan(1_000)
    expect(bots).toHaveLength(1)
    expect(bots[0]!.map((call) => call.method)).toEqual(['sendMessage', 'sendMessage', 'sendMessage'])
    expect(flush).not.toHaveBeenCalled()
  })
  it('200 even when something breaks: Telegram would send the same update for hours', async () => {
    const POST = await route()
    const log = logs()
    deps.userContext.mockRejectedValue(new Error('Privatename'))
    expect((await POST(post(update(), SECRET))).status).toBe(200)
    for (const body of ['', '{', 'null', '[]', '{"update_id":1}', '{"update_id":1,"message":{}}'])
      expect((await POST(post(body, SECRET))).status, body).toBe(200)
    expect(log()).not.toMatch(new RegExp(`Private|${FAKE_TOKEN}|${SECRET}`))
  })
  it('kinds of updates that nobody answers', async () => {
    const POST = await route()
    const { message: of, ...rest } = message('hi') as unknown as Record<string, unknown>
    for (const kind of ['edited_message', 'channel_post', 'my_chat_member', 'callback_query'])
      expect((await POST(post(JSON.stringify({ ...rest, [kind]: of }), SECRET))).status, kind).toBe(200)
    expect(bots.flat()).toEqual([])
  })
})
