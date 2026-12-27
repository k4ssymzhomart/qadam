// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { Api } from 'grammy'
import { describe, expect, it } from 'vitest'
import { problemsWith, setUpBot } from '../../../scripts/set-webhook.mjs'
import { FAKE_TOKEN, telegramServer } from './telegram'

// The script changes the real bot, so it is only ever run by the owner. Here it talks to a server of this test.
const secret = 'not-a-real-secret-of-the-webhook'
const fine = { siteUrl: 'https://school.example', token: FAKE_TOKEN, secret }

describe('scripts/set-webhook.mts', () => {
  it('sets the address with the secret, then the menu in three languages, and reads both back', async () => {
    const { url, calls } = await telegramServer(({ method }) =>
      method === 'getWebhookInfo'
        ? { ok: true, result: { url: `${fine.siteUrl}/api/telegram/webhook`, pending_update_count: 0 } }
        : method === 'getMe'
          ? { ok: true, result: { id: 1, is_bot: true, first_name: 'Test', username: 'qadam_test_bot' } }
          : { ok: true },
    )
    const { webhook, me } = await setUpBot(new Api(FAKE_TOKEN, { apiRoot: url }), fine)
    expect(calls.map((call) => call.method)).toEqual([
      'setWebhook',
      'setMyCommands',
      'setMyCommands',
      'setMyCommands',
      'getWebhookInfo',
      'getMe',
    ])
    expect(calls[0]!.payload).toEqual({
      url: 'https://school.example/api/telegram/webhook',
      secret_token: secret,
      drop_pending_updates: true,
      allowed_updates: ['message', 'callback_query'],
    })
    expect(calls[1]!.payload).toEqual({
      commands: [
        { command: 'qr', description: 'Мой QR участника' },
        { command: 'events', description: 'Мои ближайшие акции' },
        { command: 'coupon', description: 'Купон в буфет' },
        { command: 'help', description: 'Помощь' },
        { command: 'unlink', description: 'Отвязать Telegram' },
      ],
    })
    const menus = calls.slice(2, 4).map(({ payload }) => payload as { language_code: string; commands: object[] })
    expect(menus.map((menu) => [menu.language_code, menu.commands[0]])).toEqual([
      ['kk', { command: 'qr', description: 'Қатысушы QR-кодым' }],
      ['en', { command: 'qr', description: 'My participant QR' }],
    ])
    expect(webhook.url).toBe('https://school.example/api/telegram/webhook')
    expect(me.username).toBe('qadam_test_bot') // goes into TELEGRAM_BOT_INFO
  })

  it('refuses an address that is not public, a token that is none, a weak secret; never repeats a value', () => {
    expect(problemsWith(fine)).toEqual([])
    const sites = ['', 'http://school.example', 'https://localhost', 'https://school.example/', 'https://a.b/x', 'x.y']
    for (const siteUrl of sites) expect(problemsWith({ ...fine, siteUrl }), siteUrl).toHaveLength(1)
    for (const token of ['', '123456:E2E']) expect(problemsWith({ ...fine, token })).toHaveLength(1)
    for (const weak of ['', 'short', 'has a space in the middle', 'x'.repeat(257)]) {
      const problems = problemsWith({ ...fine, secret: weak })
      expect(problems).toHaveLength(1)
      if (weak) expect(problems[0]).not.toContain(weak)
    }
  })

  it('started without its variables it asks for them and touches nothing', () => {
    const env = { PATH: process.env.PATH, NODE_ENV: 'test' as const }
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/set-webhook.mts'], {
      env,
      encoding: 'utf8',
    })
    expect([status, stdout]).toEqual([1, ''])
    for (const name of ['NEXT_PUBLIC_SITE_URL', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET'])
      expect(stderr).toContain(name)
  })
})
