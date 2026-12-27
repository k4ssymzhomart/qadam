// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { telegramApi } from '@/features/telegram/api'
import { telegramBot, telegramBotInfo, telegramSendingEnabled } from '@/features/telegram/config'
import { attempt, clip, sendText } from '@/features/telegram/send'
import { BLOCKED, BOT_INFO, FAKE_TOKEN, logs, record, refusal, telegramServer, withBot, type Reply } from './telegram'

beforeEach(() => withBot())
afterEach(() => vi.unstubAllEnvs())

describe('what this deployment knows about its bot', () => {
  const set = (name: string, value: string) => vi.stubEnv(name, value)

  it('the name comes from TELEGRAM_BOT_INFO; the template, a typo and nothing count as no bot', () => {
    expect(telegramBot()).toEqual({ username: 'qadam_test_bot' })
    const template = '{"id":0,"is_bot":true,"first_name":"Qadam","username":"replace_me_bot"}'
    for (const value of [template, '', '{', 'null', '[]', '"x"', '{"id":1}', BOT_INFO.replace('true', 'false')]) {
      set('TELEGRAM_BOT_INFO', value)
      expect([telegramBot(), telegramBotInfo()], value).toEqual([null, null])
    }
    // It becomes a part of an address.
    set('TELEGRAM_BOT_INFO', BOT_INFO.replace('qadam_test_bot', 'evil/../x?y=bot'))
    expect(telegramBot()).toBeNull()
  })
  it('sending needs something that looks like a token', () => {
    expect(telegramSendingEnabled()).toBe(true)
    for (const value of ['', ' ', '123456:E2E', 'your-token-here', `${FAKE_TOKEN} `]) {
      set('TELEGRAM_BOT_TOKEN', value)
      expect(telegramSendingEnabled(), value).toBe(false)
    }
  })
  it('one client for all, and a new one for a new token', () => {
    const first = telegramApi()
    expect(telegramApi()).toBe(first)
    set('TELEGRAM_BOT_TOKEN', FAKE_TOKEN.replace('42', '43'))
    expect(telegramApi()).not.toBe(first)
  })
  it('without a token nothing leaves, even when somebody forgets to ask', async () => {
    const { api, calls } = await telegramServer()
    set('TELEGRAM_BOT_TOKEN', '123456:E2E')
    const log = logs()
    expect(await attempt(['n1'], () => sendText(api, 700, 'Hi'))).toEqual({ status: 'pending', stop: true })
    expect(calls).toEqual([])
    expect(log()).toContain('code: 401')
  })
})

describe('sendText', () => {
  it('plain text without a preview, one button per line', async () => {
    const { api, calls } = await telegramServer()
    await sendText(api, 700, '<b>*Hi*</b> https://x.test', [
      { text: 'A', url: 'https://a.test/' },
      { text: 'B', url: 'https://b.test/' },
    ])
    await sendText(api, 700, 'x'.repeat(5_000))
    expect(calls[0]).toEqual({
      method: 'sendMessage',
      payload: {
        chat_id: 700,
        text: '<b>*Hi*</b> https://x.test',
        link_preview_options: { is_disabled: true },
        reply_markup: {
          inline_keyboard: [[{ text: 'A', url: 'https://a.test/' }], [{ text: 'B', url: 'https://b.test/' }]],
        },
      },
    })
    expect(calls[1]!.payload.text).toHaveLength(3_500)
    expect(calls[1]!.payload).not.toHaveProperty('reply_markup')
  })
  it('clip never leaves half a letter', () => {
    expect(clip('абв', 3)).toBe('абв')
    expect(clip('абвг', 3)).toBe('аб…')
    expect(clip('аб😀г', 4)).toBe('аб…')
  })
})

describe('attempt: what became of a message', () => {
  const outcomes: [string, Reply | null, object, string][] = [
    ['the bot was blocked', BLOCKED, { status: 'failed', blocked: true }, '403'],
    ['the chat is gone', refusal(400, 'Bad Request: chat not found'), { status: 'failed', stop: false }, '400'],
    ['a pause too long for us', refusal(429, 'Too Many Requests', { retry_after: 60 }), PENDING(), '429'],
    ['a token that was revoked', refusal(401, 'Unauthorized'), PENDING(), '401'],
    // It may have arrived: never again, and never «sent».
    ['their server failed', refusal(502, 'Bad Gateway'), { status: 'failed', stop: true }, '502'],
    ['the answer got lost', null, { status: 'failed', stop: true }, 'no_answer'],
  ]
  function PENDING() {
    return { status: 'pending', stop: true }
  }
  it.each(outcomes)('%s', async (_, reply, outcome, code) => {
    const { api, calls } = await telegramServer(() => reply)
    const log = logs()
    expect(await attempt(['n1', 'n2'], () => sendText(api, 700123, 'Privatetext'))).toEqual(outcome)
    expect(calls).toHaveLength(1)
    expect(log()).toContain(code)
    expect(log()).toContain("'n1', 'n2'")
    expect(log()).not.toMatch(/700123|Private|FAKE_TOKEN|127\.0\.0\.1/)
  })

  it('waits for a short pause and sends once more', async () => {
    const { api, calls } = await telegramServer((_, i) =>
      i === 0 ? refusal(429, 'Too Many Requests', { retry_after: 1 }) : { ok: true },
    )
    const start = Date.now()
    expect(await attempt(['n1'], () => sendText(api, 700, 'Hi'))).toEqual({ status: 'sent' })
    expect(calls).toHaveLength(2)
    expect(Date.now() - start).toBeGreaterThanOrEqual(1_000)
  })
  it('nobody there at all: it never left, so it waits', async () => {
    const { api, close } = await telegramServer()
    await close()
    const log = logs()
    expect(await attempt(['n1'], () => sendText(api, 700, 'Hi'))).toEqual({ status: 'pending', stop: true })
    expect(log()).toContain('ECONNREFUSED')
    expect(log()).not.toContain('FAKE_TOKEN')
  })
  it('a text that could not be written', async () => {
    const log = logs()
    const broken = async () => {
      throw new Error('Privatename')
    }
    expect(await attempt(['n1'], broken)).toEqual({ status: 'failed' })
    expect(log()).toContain('internal')
    expect(log()).not.toContain('Privatename')
  })
  it('the client of the app has the same rules', async () => {
    const calls = record(telegramApi())
    expect(await attempt([], () => sendText(telegramApi(), 700, 'Hi'))).toEqual({ status: 'sent' })
    expect(calls).toHaveLength(1)
  })
})
