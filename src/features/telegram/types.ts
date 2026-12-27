// Types of the bot that carry no code, so that `kinds.ts` and client components can use them.
import type { useTranslations } from 'next-intl'
import type { Database } from '@/lib/supabase/types'
import type { MutableKind } from './groups'

/** The translator of `telegram`: `translatorsFor(locale).telegram` */
export type TelegramTranslator = ReturnType<typeof useTranslations<'telegram'>>
export type TelegramKey = Parameters<TelegramTranslator>[0]

/** A row of `claim_telegram_batch` */
export type ClaimedRow = Database['public']['Functions']['claim_telegram_batch']['Returns'][number]

export type TelegramLink = {
  /** Without «@»; null for a Telegram that has no name */
  username: string | null
  /** The bot was stopped in Telegram: nothing arrives until the person writes to it again. */
  blocked: boolean
}
export type NotificationPrefs = {
  /** «Присылать в Telegram» */
  telegram: boolean
  /** The kinds of the groups that are switched off (`isGroupOn`, `withGroup`) */
  muted: MutableKind[]
}
/** `getTelegramOffer`; null: nothing about Telegram is shown */
export type TelegramOffer = { bot: string; linked: boolean } | null
