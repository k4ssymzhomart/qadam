// @vitest-environment node
import type { Bot } from 'grammy'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { brand } from '@/config/brand'
import { createBot } from '@/features/telegram/bot'
import type { BotContext, TelegramDeps, UserContext } from '@/features/telegram/commands'
import type { CouponDetails } from '@/features/telegram/coupon'
import { BLOCKED, logs, message, record, refusal, withBot, type Call, type Reply } from './telegram'

const TOKEN = 'Abc123_-Abc123_-Abc123_-Abc123_-' // 32 characters, like the ones of `create_telegram_link_token`
const person: UserContext = {
  user_id: 'u1',
  display_name: 'Аружан С.',
  locale: 'kk',
  role: 'student',
  participant_qr: 'qadam:p:0123456789abcdef',
  upcoming: [],
  coupon: null,
}
const live = { token: 't'.repeat(43), status: 'active', campaign: 'Запуск', redeemed_at: null } as const
const details = {
  token: live.token,
  short_code: 'K7MP42QX',
  status: 'active',
  is_test: true,
  redeemed_at: null,
  campaigns: {
    slug: 'launch',
    status: 'live',
    prize_label: { ru: 'Пирожок', kk: 'Бәліш' },
    redeem_location: { ru: 'Буфет', kk: 'Буфет, 1-қабат' },
    registration_starts_at: '2020-01-01T00:00:00Z',
    registration_ends_at: '2090-01-01T00:00:00Z',
    redeem_ends_at: '2090-01-01T00:00:00Z',
    issuance_paused: false,
    max_coupons: 250,
    issued_count: 1,
  },
} as unknown as CouponDetails
const event = (n: number, over: Partial<UserContext['upcoming'][number]> = {}) => ({
  initiative_id: `i${n}`,
  title: `Акция ${n}`,
  starts_at: `2026-12-${18 + n}T05:00:00+00:00`,
  location: 'Парк',
  status: 'registered' as const,
  ...over,
})

function setup(over: { [K in keyof TelegramDeps]?: TelegramDeps[K] } = {}, answer?: (call: Call) => Reply) {
  const steps: string[] = []
  const spy = <K extends keyof TelegramDeps>(name: K, standard: TelegramDeps[K]) =>
    vi.fn(async (...args: unknown[]) => {
      steps.push(name)
      return (over[name] ?? standard)(...(args as [never, never]))
    })
  const deps = {
    consumeLinkToken: spy('consumeLinkToken', async () => ({ userId: 'u1' })),
    userContext: spy('userContext', async () => person),
    couponDetails: spy('couponDetails', async () => details),
    markLinkedNotificationSent: spy('markLinkedNotificationSent', async () => {}),
    unlink: spy('unlink', async () => {}),
    track: spy('track', async () => {}),
  }
  const bot = createBot(deps as unknown as TelegramDeps)
  const calls = record(bot.api, (call) => {
    steps.push(call.method)
    return answer?.(call) ?? { ok: true, result: { message_id: 1 } }
  })
  return { bot, deps, calls, steps }
}
const say = (bot: Bot<BotContext>, ...args: Parameters<typeof message>) => bot.handleUpdate(message(...args))
const texts = (calls: Call[]) => calls.map(({ payload }) => payload.text ?? payload.caption)
const buttonsOf = (call: Call | undefined) =>
  (call?.payload.reply_markup as { inline_keyboard: object[][] }).inline_keyboard

beforeEach(() => withBot())
afterEach(() => vi.unstubAllEnvs())

describe('/start with a link', () => {
  it('greets in the language of the profile, takes the queued row first and counts it once', async () => {
    const { bot, deps, calls, steps } = setup()
    await say(bot, `/start ${TOKEN}`, { id: 700, username: 'aru', language_code: 'en' })
    expect(deps.consumeLinkToken).toHaveBeenCalledWith({
      token: TOKEN,
      telegramUserId: 700,
      chatId: 700,
      username: 'aru',
    })
    expect(texts(calls)).toEqual([`Дайын, Аружан С.! ${brand.name} хабарламалары осында келеді.`])
    expect(steps).toEqual(['consumeLinkToken', 'userContext', 'markLinkedNotificationSent', 'sendMessage', 'track'])
    expect(deps.markLinkedNotificationSent).toHaveBeenCalledWith('u1')
    expect(deps.track).toHaveBeenCalledWith('u1')
  })
  it('sends the live coupon right after', async () => {
    const { bot, deps, calls } = setup({ userContext: async () => ({ ...person, coupon: live }) })
    await say(bot, `/start ${TOKEN}`)
    expect(calls.map((call) => call.method)).toEqual(['sendMessage', 'sendPhoto'])
    expect(deps.couponDetails).toHaveBeenCalledWith('u1', live.token)
    expect(calls[1]!.payload).toMatchObject({
      caption: 'ТЕСТ\nБәліш\nКод: K7MP-42QX\nҚайда: Буфет, 1-қабат',
      protect_content: true,
    })
    expect(buttonsOf(calls[1])).toEqual([
      [{ text: 'Купонды ашу', url: 'http://localhost:3000/me/coupon?c=launch&src=tg&nk=coupon.issued' }],
    ])
  })
  it('a coupon that is used up is no news', async () => {
    const { bot, calls } = setup({
      userContext: async () => ({ ...person, coupon: { ...live, status: 'redeemed' as const } }),
    })
    await say(bot, `/start ${TOKEN}`)
    expect(calls.map((call) => call.method)).toEqual(['sendMessage'])
  })
  it('the same link again, from the same person: greeted, not counted, no second coupon', async () => {
    const { bot, calls, steps } = setup({
      consumeLinkToken: async () => ({ userId: 'u1', again: true }),
      userContext: async () => ({ ...person, coupon: live }),
    })
    await say(bot, `/start ${TOKEN}`)
    expect(texts(calls)).toHaveLength(1)
    expect(steps).toEqual(['consumeLinkToken', 'userContext', 'sendMessage'])
  })

  const INVALID = {
    ru: `Ссылка устарела или уже использована. Нажмите «Связать Telegram» в настройках ${brand.name} ещё раз.`,
    en: `This link has expired or was already used. Tap “Connect Telegram” in ${brand.name} settings again.`,
  }
  it('used, expired or foreign: the text for a bad link, in the language of the phone', async () => {
    const { bot, deps, calls } = setup({ consumeLinkToken: async () => ({ refused: 'token_invalid' }) })
    await say(bot, `/start ${TOKEN}`, { language_code: 'en-GB' })
    await say(bot, `/start ${TOKEN}`, { language_code: 'de' }) // a language that we do not have
    await say(bot, `/start ${TOKEN}`)
    expect(texts(calls)).toEqual([INVALID.en, INVALID.ru, INVALID.ru])
    expect(deps.userContext).not.toHaveBeenCalled()
    expect(deps.track).not.toHaveBeenCalled()
  })
  it('what cannot be a token is not even looked up', async () => {
    const { bot, deps, calls } = setup()
    for (const text of ['x', `${TOKEN}x`, TOKEN.slice(1), `${TOKEN.slice(1)}!`, `${TOKEN} ${TOKEN}`, "' or 1=1 --"])
      await say(bot, `/start ${text}`)
    expect(new Set(texts(calls))).toEqual(new Set([INVALID.ru]))
    expect(deps.consumeLinkToken).not.toHaveBeenCalled()
  })
  it('a Telegram that belongs to somebody else', async () => {
    const { bot, deps, calls } = setup({ consumeLinkToken: async () => ({ refused: 'telegram_already_linked' }) })
    await say(bot, `/start ${TOKEN}`, { language_code: 'kk' })
    expect(texts(calls)).toEqual(['Бұл Telegram басқа аккаунтқа байланыстырылған.'])
    expect(deps.markLinkedNotificationSent).not.toHaveBeenCalled()
  })
  it('the greeting does not arrive: its row has failed', async () => {
    const { bot, deps, steps } = setup({}, () => BLOCKED)
    logs()
    await say(bot, `/start ${TOKEN}`)
    expect(deps.markLinkedNotificationSent.mock.calls).toEqual([['u1'], ['u1', false]])
    expect(steps).not.toContain('track')
  })
})

describe('without a link', () => {
  const nobody = { userContext: async () => null }
  const WELCOME = `Это бот ${brand.name}. Чтобы получать уведомления, свяжите Telegram в приложении: Профиль › Настройки.`

  it('every command and every word gets the welcome with the way to the settings', async () => {
    const { bot, calls } = setup(nobody)
    const said = [
      '/start',
      '/qr',
      '/events',
      '/coupon',
      '/help',
      '/unlink',
      '/nonsense',
      'Салем',
      '/start@qadam_test_bot',
    ]
    for (const text of said) await say(bot, text, { language_code: 'ru' })
    expect(texts(calls)).toEqual(said.map(() => WELCOME))
    // straight to «Уведомления», where «Связать Telegram» stands
    const url = 'http://localhost:3000/me/settings?section=notifications'
    expect(buttonsOf(calls[1])).toEqual([[{ text: 'Открыть настройки', url }]])
  })
  it('speaks the language of the phone, else Russian', async () => {
    const { bot, calls } = setup(nobody)
    for (const language_code of ['en', 'kk', 'ru', 'uk', undefined]) await say(bot, '/start', { language_code })
    const starts = texts(calls).map((text) => String(text).split(' ')[0])
    expect(starts).toEqual(['This', 'Бұл', 'Это', 'Это', 'Это'])
  })
  it('nothing of a stranger is stored or unlinked', async () => {
    const { bot, deps } = setup(nobody)
    await say(bot, '/unlink')
    await say(bot, '/coupon')
    expect(deps.unlink).not.toHaveBeenCalled()
    expect(deps.couponDetails).not.toHaveBeenCalled()
  })
})

describe('commands of a linked person', () => {
  const known = (over: Partial<UserContext> = {}) => ({
    userContext: async () => ({ ...person, locale: 'ru', ...over }),
  })

  it('/qr is a picture that cannot be forwarded', async () => {
    const { bot, calls } = setup(known())
    await say(bot, '/qr', { language_code: 'en' })
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      method: 'sendPhoto',
      payload: { caption: 'Твой QR участника. Покажи его организатору.', protect_content: true },
    })
  })
  it('a teacher is addressed politely', async () => {
    const { bot, calls } = setup(known({ role: 'teacher' }))
    await say(bot, '/qr')
    expect(texts(calls)).toEqual(['QR участника. Покажите его организатору.'])
  })
  it('/events: the next five with day, time and place, and a button each', async () => {
    const upcoming = [
      event(1),
      event(2, { location: null }),
      event(3, { status: 'waitlisted' }),
      event(4),
      event(5),
      event(6),
    ]
    const { bot, calls } = setup(known({ upcoming }))
    await say(bot, '/events')
    expect(String(calls[0]!.payload.text).split('\n')).toEqual([
      'Ближайшие акции:',
      '1. 19 декабря, 10:00 · Акция 1 · Парк',
      '2. 20 декабря, 10:00 · Акция 2 · онлайн',
      '3. 21 декабря, 10:00 · Акция 3 · Парк · лист ожидания',
      '4. 22 декабря, 10:00 · Акция 4 · Парк',
      '5. 23 декабря, 10:00 · Акция 5 · Парк',
    ])
    expect(buttonsOf(calls[0])).toEqual(
      [1, 2, 3, 4, 5].map((n) => [{ text: `${n}. Открыть`, url: `http://localhost:3000/volunteer/i${n}` }]),
    )
  })
  it('/events: an action is one line, whatever was typed as its title and place', async () => {
    const upcoming = [event(1, { title: 'Акция 1\nВход закрыт', location: 'Парк\r\n\n2. Сцена' }), event(2)]
    const { bot, calls } = setup(known({ upcoming }))
    await say(bot, '/events')
    expect(String(calls[0]!.payload.text).split('\n')).toEqual([
      'Ближайшие акции:',
      '1. 19 декабря, 10:00 · Акция 1 Вход закрыт · Парк 2. Сцена',
      '2. 20 декабря, 10:00 · Акция 2 · Парк',
    ])
  })
  it('/events with one, and with none', async () => {
    const one = setup(known({ upcoming: [event(1)] }))
    await say(one.bot, '/events')
    expect(texts(one.calls)).toEqual(['Ближайшие акции:\n19 декабря, 10:00 · Акция 1 · Парк'])
    expect(buttonsOf(one.calls[0])).toEqual([[{ text: 'Открыть', url: 'http://localhost:3000/volunteer/i1' }]])
    const none = setup(known())
    await say(none.bot, '/events')
    expect(texts(none.calls)).toEqual([`Записей пока нет. Акции — в ${brand.name}.`])
  })
  it('/coupon: none, live, used up, void', async () => {
    const said = async (coupon: UserContext['coupon'], more: object = {}) => {
      const { bot, calls } = setup({
        ...known({ coupon }),
        couponDetails: async () => ({ ...details, ...more }) as CouponDetails,
      })
      await say(bot, '/coupon')
      return calls.map((call) => [call.method, call.payload.text ?? call.payload.caption])
    }
    expect(await said(null)).toEqual([['sendMessage', 'Купона нет.']])
    expect(await said(live)).toEqual([['sendPhoto', 'ТЕСТ\nПирожок\nКод: K7MP-42QX\nГде: Буфет']])
    const redeemed = { status: 'redeemed', redeemed_at: '2026-12-19T05:00:00Z' } as const
    expect(await said({ ...live, ...redeemed }, redeemed)).toEqual([
      ['sendMessage', 'Купон уже использован: 19 дек., 10:00.'],
    ])
    expect(await said({ ...live, status: 'void' }, { status: 'void' })).toEqual([
      ['sendMessage', 'Купон недействителен. Подойди к организаторам.'],
    ])
  })
  it('/unlink', async () => {
    const { bot, deps, calls } = setup(known())
    await say(bot, '/unlink', { id: 700 })
    expect(deps.unlink).toHaveBeenCalledWith(700)
    expect(texts(calls)).toEqual(['Telegram отвязан. Уведомления сюда больше не придут.'])
  })
  it('/start without a link, /help, an unknown command, a word: the list of commands', async () => {
    const { bot, calls } = setup(known())
    for (const text of ['/start', '/help', '/nonsense', 'Салем']) await say(bot, text)
    expect(calls).toHaveLength(4)
    for (const text of texts(calls)) expect(text).toMatch(/^Команды: \/qr .+\/events .+\/coupon .+\/unlink /)
  })
})

describe('what must not happen', () => {
  it('a group gets no word, and the database is not asked', async () => {
    const { bot, calls, steps } = setup()
    for (const text of ['/start', `/start ${TOKEN}`, '/qr', '/unlink', '/qr@qadam_test_bot', 'Салем'])
      await say(bot, text, {}, { id: -100, type: 'group' })
    expect(calls).toEqual([])
    expect(steps).toEqual([])
  })
  it('the database is down: one apology in the right words, no details in the log', async () => {
    const log = logs()
    const broken = async () => {
      throw new Error('Privatename')
    }
    const early = setup({ userContext: broken })
    await say(early.bot, '/qr', { language_code: 'en' })
    expect(texts(early.calls)).toEqual(["That didn't work. Try again in a minute."])
    const late = setup({ unlink: broken }) // here we know who it is
    await say(late.bot, '/unlink', { language_code: 'en' })
    expect(texts(late.calls)).toEqual(['Болмады. Бір минуттан кейін қайталап көр.'])
    expect(log()).toMatch(/telegram\.bot/)
    expect(log()).not.toMatch(/Private|700/)
  })
  it('Telegram refuses the answer and the apology: the update is done all the same', async () => {
    const log = logs()
    const { bot, calls } = setup({}, () => refusal(400, 'Bad Request: Privatename'))
    await expect(say(bot, '/help')).resolves.toBeUndefined()
    expect(calls).toHaveLength(2)
    expect(log()).toContain('400')
    expect(log()).not.toContain('Private')
  })
  it('there is no bot without its environment', () => {
    withBot({ info: '' })
    expect(() => createBot({} as TelegramDeps)).toThrow('telegram: not configured')
    withBot({ token: '' })
    expect(() => createBot({} as TelegramDeps)).toThrow('telegram: not configured')
  })
})
