// The database behind the bot, with the secret key: the webhook has no session, Telegram's own id of the person decides.
import 'server-only'
import { createHash } from 'node:crypto'
import { track } from '@/features/analytics/track'
import { isLocale } from '@/i18n/locales'
import { createAdminClient } from '@/lib/supabase/admin'
import type { LinkRefusal, TelegramDeps, UserContext } from './commands'
import { loadCoupon } from './coupon'

const isRefusal = (message: string): message is LinkRefusal =>
  message === 'token_invalid' || message === 'telegram_already_linked'

/** The bot says «Не получилось», the log says where. */
function failed(scope: string, { code }: { code: string }): Error {
  console.error({ scope: `telegram.${scope}`, code })
  return new Error(`telegram: ${scope}`)
}

export function productionDeps(): TelegramDeps {
  const db = createAdminClient()

  async function readContext(telegramUserId: number) {
    const { data, error } = await db.rpc('telegram_user_context', { p_telegram_user_id: telegramUserId })
    if (error) throw failed('context', error)
    return data as UserContext | null
  }

  return {
    async consumeLinkToken({ token, telegramUserId, chatId, username }) {
      const { data, error } = await db.rpc('consume_telegram_link_token', {
        p_token: token,
        p_telegram_user_id: telegramUserId,
        p_chat_id: chatId,
        p_username: username,
      })
      if (!error) return { userId: data }
      if (!isRefusal(error.message)) throw failed('link', error)
      if (error.message === 'token_invalid') {
        // Telegram delivers an update again when our answer got lost, and people tap «Start» twice: the same person with the
        // same fresh link is linked already.
        const { data: used } = await db
          .from('telegram_link_tokens')
          .select('user_id')
          .eq('token_hash', createHash('sha256').update(token).digest('hex'))
          .eq('consumed_by_telegram_user_id', telegramUserId)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle()
        if (used) return { userId: used.user_id, again: true }
      }
      return { refused: error.message }
    },

    async userContext(telegramUserId) {
      const person = await readContext(telegramUserId)
      if (person) return person
      // Nobody can write to a bot they have blocked: a message says that it is welcome again.
      const { data, error } = await db
        .from('telegram_links')
        .update({ is_blocked: false })
        .eq('telegram_user_id', telegramUserId)
        .eq('is_blocked', true)
        .select('user_id')
      if (error) throw failed('unblock', error)
      return data.length > 0 ? readContext(telegramUserId) : null
    },

    couponDetails: (userId, token) => loadCoupon(db, userId, { token }),

    async markLinkedNotificationSent(userId, arrived = true) {
      const now = Date.now()
      const { error } = await db
        .from('notifications')
        .update({ telegram_status: arrived ? 'sent' : 'failed', telegram_sent_at: new Date(now).toISOString() })
        .eq('user_id', userId)
        .eq('kind', 'telegram.linked')
        .eq('telegram_status', arrived ? 'pending' : 'sent')
        .gt('created_at', new Date(now - 60_000).toISOString())
      // The person is linked and gets the greeting, whatever the row says.
      if (error) console.error({ scope: 'telegram.linked', code: error.code })
    },

    async unlink(telegramUserId) {
      const { error } = await db.from('telegram_links').delete().eq('telegram_user_id', telegramUserId)
      if (error) throw failed('unlink', error)
    },

    async track(userId) {
      const { data } = await db.from('profiles').select('role, school_id, grade, locale').eq('id', userId).maybeSingle()
      await track(
        'telegram_linked',
        {},
        {
          userId,
          role: data?.role,
          schoolId: data?.school_id,
          grade: data?.grade,
          locale: isLocale(data?.locale) ? data.locale : null,
        },
      )
    },
  }
}
