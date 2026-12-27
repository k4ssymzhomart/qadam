// The readers of the bot, and the messages that the jobs send themselves: those of the daily batch and the digests. Who may
// be written to follows `private.notify` and `claim_telegram_batch`.
import 'server-only'
import { everyRow } from '@/features/reviews/every-row'
import { pause, PAUSE_MS } from '@/features/telegram/flush'
import { attempt, book, sendText, type Button, type Outcome } from '@/features/telegram/send'
import type { Role } from '@/lib/auth/routes'
import { logFailure, type Db, type Job } from './job'

/** Somebody who linked Telegram and has not blocked the bot */
export type Reader = {
  id: string
  chatId: number
  locale: string
  role: Role
  schoolId: string | null
  /** Through with onboarding, and confirmed by the school */
  isMember: boolean
  grade: number | null
  interests: string[]
  skills: string[]
  prefs: unknown
}

export async function readReaders(db: Db): Promise<Reader[]> {
  const rows = await everyRow('readers', (from, to) =>
    db
      .from('telegram_links')
      .select(
        `user_id, chat_id, profiles!inner(role, locale, school_id, school_verified_at, onboarded_at, grade, interests, skills,
          profile_private!profile_private_user_id_fkey!inner(notification_prefs))`,
      )
      .eq('is_blocked', false)
      .order('user_id')
      .range(from, to),
  )
  return rows.map(({ user_id, chat_id, profiles: person }) => ({
    id: user_id,
    chatId: chat_id,
    locale: person.locale,
    role: person.role,
    schoolId: person.school_id,
    isMember: person.onboarded_at !== null && person.school_verified_at !== null,
    grade: person.grade,
    interests: person.interests,
    skills: person.skills,
    prefs: person.profile_private.notification_prefs,
  }))
}

/** «Присылать в Telegram» is on, and this kind is not switched off. */
export function wants({ prefs }: Pick<Reader, 'prefs'>, kind: string): boolean {
  const { telegram, telegram_muted: muted } = (prefs ?? {}) as { telegram?: unknown; telegram_muted?: unknown }
  return String(telegram) !== 'false' && !(Array.isArray(muted) && muted.includes(kind))
}

export type Message = { text: string; button: Button }

/** Sent, paced and booked as in the fan-out. `ids`: the rows that this message stands for, claimed before. */
export async function writeTo(
  { db, api }: Pick<Job, 'db' | 'api'>,
  { id, chatId }: Pick<Reader, 'id' | 'chatId'>,
  { text, button }: Message,
  ids: string[] = [],
): Promise<Outcome> {
  const paced = pause(PAUSE_MS)
  const outcome = await attempt(ids, () => sendText(api!, chatId, text, [button]))
  await Promise.all([book(db, { userId: id, chatId, ids }, outcome), paced])
  return outcome
}

/**
 * How many people were written to. One who fails does not hold up the next one; when Telegram takes nothing at all, nobody
 * else is tried, so their rows wait for the next run.
 */
export async function writeToEach(
  part: string,
  readers: readonly Reader[],
  write: (reader: Reader) => Promise<Outcome | null>,
): Promise<number> {
  let sent = 0
  let failed = 0
  for (const reader of readers) {
    try {
      const outcome = await write(reader)
      if (outcome?.status === 'sent') sent += 1
      if (!outcome?.stop) continue
      failed += 1
      break
    } catch (error) {
      failed += 1
      logFailure(part, error)
    }
  }
  if (failed > 0) throw new Error(`${part}: failed for ${failed}`)
  return sent
}
