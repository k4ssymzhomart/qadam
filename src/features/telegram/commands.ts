// What the bot answers (P7 §5.7). Only in private chats: a group gets no word. The database is behind `TelegramDeps`, so the
// tests run without one, and nothing here waits for the fan-out: Telegram repeats an update that takes too long.
import 'server-only'
import { InputFile, type ChatTypeContext, type Composer, type Context } from 'grammy'
import { brand } from '@/config/brand'
import { translatorsFor, type Translators } from '@/features/notifications/translators'
import { fromAcceptLanguage } from '@/i18n/locales'
import type { Database } from '@/lib/supabase/types'
import { renderQrPng } from '@/lib/qr'
import { getSiteUrl } from '@/lib/site-url'
import { sendCouponPhoto, type CouponDetails } from './coupon'
import { messageText, textOptions, type Button } from './send'
import { oneLine } from './typed-words'

type Enums = Database['public']['Enums']

/** What `telegram_user_context` gives; the display name is the only name in it. */
export type UserContext = {
  user_id: string
  display_name: string
  locale: string
  role: Enums['app_role']
  participant_qr: string
  /** Everything that is ahead, the next one first */
  upcoming: {
    initiative_id: string
    title: string
    starts_at: string
    location: string | null
    status: 'registered' | 'waitlisted'
  }[]
  /** The newest coupon of a campaign that is live */
  coupon: { token: string; status: Enums['coupon_status']; campaign: string; redeemed_at: string | null } | null
}

export type LinkRefusal = 'token_invalid' | 'telegram_already_linked'
export type TelegramDeps = {
  /** `again`: this Telegram has used the same link a moment ago. */
  consumeLinkToken: (from: {
    token: string
    telegramUserId: number
    chatId: number
    username?: string
  }) => Promise<{ userId: string; again?: boolean } | { refused: LinkRefusal }>
  /** null for a Telegram without an account */
  userContext: (telegramUserId: number) => Promise<UserContext | null>
  couponDetails: (userId: string, token: string) => Promise<CouponDetails | null>
  /**
   * The greeting says what the queued row says. It is taken before the greeting, so that the fan-out does not send it as well;
   * `false` afterwards: the greeting did not arrive.
   */
  markLinkedNotificationSent: (userId: string, arrived?: boolean) => Promise<void>
  unlink: (telegramUserId: number) => Promise<void>
  track: (userId: string) => Promise<void>
}

const TOKEN = /^[A-Za-z0-9_-]{32}$/
const EVENTS_AT_MOST = 5

/** `person`: whose Telegram this is, as soon as we have asked */
export type BotContext = Context & { person?: UserContext | null }
type Chat = ChatTypeContext<BotContext, 'private'>

/** The language of the account; before we know it the one of the phone, as far as we speak it */
export const wordsOf = ({ person, from }: BotContext): Translators =>
  translatorsFor(person ? person.locale : fromAcceptLanguage(from?.language_code))

export function registerCommands(bot: Composer<BotContext>, deps: TelegramDeps): void {
  const chat = bot.chatType('private')
  const say = (ctx: Chat, text: string, buttons: Button[] = []) => ctx.reply(messageText(text), textOptions(buttons))

  const welcome = (ctx: Chat) => {
    const { telegram } = wordsOf(ctx)
    const settings = {
      text: telegram('start.settingsButton'),
      url: `${getSiteUrl()}/me/settings?section=notifications`,
    }
    return say(ctx, telegram('start.welcome', { brand: brand.name }), [settings])
  }
  const coupon = async (ctx: Chat, person: UserContext, words: Translators) => {
    const own = person.coupon && (await deps.couponDetails(person.user_id, person.coupon.token))
    return own ? sendCouponPhoto(ctx.api, ctx.chat.id, own, words) : say(ctx, words.telegram('coupon.none'))
  }
  /** For people whose Telegram is linked; everybody else learns how to link it. */
  const known = (answer: (ctx: Chat, person: UserContext, words: Translators) => unknown) => async (ctx: Chat) => {
    ctx.person = await deps.userContext(ctx.from.id)
    await (ctx.person ? answer(ctx, ctx.person, wordsOf(ctx)) : welcome(ctx))
  }
  const help = known((ctx, _, { telegram }) => say(ctx, telegram('help')))

  async function link(ctx: Chat, token: string) {
    const { telegram } = wordsOf(ctx)
    const { id, username } = ctx.from
    const linked = TOKEN.test(token)
      ? await deps.consumeLinkToken({ token, telegramUserId: id, chatId: ctx.chat.id, username })
      : { refused: 'token_invalid' as const }
    if ('refused' in linked && linked.refused === 'telegram_already_linked') return say(ctx, telegram('alreadyLinked'))
    const person = 'refused' in linked ? null : await deps.userContext(id)
    if ('refused' in linked || person?.user_id !== linked.userId)
      return say(ctx, telegram('link.tokenInvalid', { brand: brand.name }))

    ctx.person = person
    const words = wordsOf(ctx)
    const greet = () => say(ctx, words.telegram('link.done', { name: person.display_name, brand: brand.name }))
    if (linked.again) return greet()
    await deps.markLinkedNotificationSent(person.user_id)
    try {
      await greet()
    } catch (error) {
      await deps.markLinkedNotificationSent(person.user_id, false)
      throw error
    }
    await deps.track(person.user_id)
    if (person.coupon?.status === 'active') await coupon(ctx, person, words)
  }

  // Whoever is linked already needs the commands, not the advice to link.
  chat.command('start', (ctx) => (ctx.match ? link(ctx, ctx.match) : help(ctx)))
  chat.command(
    'qr',
    known(async (ctx, person, { telegram }) => {
      const qr = await renderQrPng(person.participant_qr, 512, 4)
      const caption = telegram('qr.caption', { role: person.role })
      return ctx.replyWithPhoto(new InputFile(qr, 'qr.png'), { caption, protect_content: true })
    }),
  )
  chat.command(
    'events',
    known((ctx, person, { telegram, format }) => {
      const next = person.upcoming.slice(0, EVENTS_AT_MOST)
      if (next.length === 0) return say(ctx, telegram('events.empty', { brand: brand.name }))
      // Several buttons look the same, so each has the number of its line.
      const number = (i: number) => (next.length > 1 ? `${i + 1}. ` : '')
      const lines = next.map((event, i) => {
        const line = telegram('events.line', {
          date: format.date(event.starts_at),
          time: format.time(event.starts_at),
          title: event.title,
          place: event.location?.trim() || telegram('events.online'),
        })
        const waiting = event.status === 'waitlisted' ? ` · ${telegram('events.waitlisted')}` : ''
        return `${number(i)}${oneLine(line)}${waiting}`
      })
      const buttons = next.map((event, i) => ({
        text: `${number(i)}${telegram('open')}`,
        url: `${getSiteUrl()}/volunteer/${event.initiative_id}`,
      }))
      return say(ctx, [telegram('events.title'), ...lines].join('\n'), buttons)
    }),
  )
  chat.command('coupon', known(coupon))
  chat.command(
    'unlink',
    known(async (ctx, _, { telegram }) => {
      await deps.unlink(ctx.from.id)
      return say(ctx, telegram('unlink.done'))
    }),
  )
  // `/help`, a command that does not exist, a word, a sticker
  chat.on('message', help)
}
