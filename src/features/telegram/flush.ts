// The fan-out (P7 §5.7, docs/03 §12.5): claims pending rows, writes one message per person and books what became of it.
// `flushTelegram()` loads this file only when there is a bot.
import 'server-only'
import type { Api } from 'grammy'
import { translatorsFor } from '@/features/notifications/translators'
import { loadCoupon, sendCouponPhoto } from './coupon'
import { groupForSending, messageFor, type Letter } from './render'
import { attempt, book, mark, sendText, type Db } from './send'
import type { ClaimedRow } from './types'

const BATCH = 50
/** ≈ 25 messages a second; Telegram allows 30 */
export const PAUSE_MS = 40
export const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** Telegram takes longer to answer than we pause: with three on their way, 500 people have theirs within half a minute. */
const LANES = 3

export type FlushResult = { sent: number; failed: number }

export async function flush(db: Db, api: Api, budgetMs: number): Promise<FlushResult> {
  const until = Date.now() + budgetMs
  const total: FlushResult = { sent: 0, failed: 0 }
  while (Date.now() < until) {
    const { data, error } = await db.rpc('claim_telegram_batch', { p_limit: BATCH })
    if (error) console.error({ scope: 'telegram.claim', code: error.code })
    if (error || data.length === 0) break
    if (!(await sendBatch(db, api, data, until, total))) break
  }
  return total
}

/** False ends the run: the time is over, or Telegram takes nothing now. */
async function sendBatch(db: Db, api: Api, rows: ClaimedRow[], until: number, total: FlushResult): Promise<boolean> {
  const waiting = groupForSending(rows)
  // The claim has marked all rows as sent. Until each one is, it counts as failed: when this process is killed in the middle,
  // nothing that never left is called sent, and nothing that left goes out again.
  await mark(db, idsOf(rows), 'failed')
  let going = true
  let turn = Promise.resolve()
  const lane = async (schools: Schools) => {
    while (going && waiting.length > 0) {
      await (turn = turn.then(() => pause(PAUSE_MS)))
      const letter = going && Date.now() < until ? waiting.shift() : undefined
      if (!letter) return
      const ids = idsOf(letter.rows)
      const outcome = await attempt(ids, () => deliver(db, api, letter, schools))
      if (outcome.stop) going = false
      if (outcome.status !== 'pending') total[outcome.status] += ids.length
      await book(db, { ...letter, ids }, outcome)
    }
  }
  try {
    const schools = await schoolNames(db, rows)
    await Promise.all(Array.from({ length: LANES }, () => lane(schools)))
  } finally {
    // What nobody has tried waits for the next run.
    await mark(db, idsOf(waiting.flatMap((letter) => letter.rows)), 'pending')
  }
  return going && waiting.length === 0
}

const idsOf = (rows: ClaimedRow[]) => rows.map((row) => row.notification_id)

async function deliver(db: Db, api: Api, { userId, chatId, locale, rows }: Letter, schools: Schools) {
  const words = translatorsFor(locale)
  const [first] = rows
  if (first?.kind === 'coupon.issued') {
    const campaignId = (first.payload as { campaign_id?: unknown }).campaign_id
    const coupon = typeof campaignId === 'string' ? await loadCoupon(db, userId, { campaignId }) : null
    if (coupon) return sendCouponPhoto(api, chatId, coupon, words)
  }
  const school = schools.get(userId)
  const complete = rows.map((row) =>
    row.kind === 'membership.verified' && school
      ? { ...row, payload: { school: school[`name_${words.locale}`] ?? school.name_ru } }
      : row,
  )
  const { text, button } = messageFor(complete, words)
  return sendText(api, chatId, text, [button])
}

/** `membership.verified` has an empty payload: the name of the school belongs to the reader's language. */
async function schoolNames(db: Db, rows: ClaimedRow[]) {
  const people = rows.filter((row) => row.kind === 'membership.verified').map((row) => row.user_id)
  if (people.length === 0) return new Map<string, SchoolName>()
  const { data, error } = await db.from('profiles').select('id, schools(name_ru, name_kk, name_en)').in('id', people)
  if (error) console.error({ scope: 'telegram.schools', code: error.code }) // The title alone goes out.
  return new Map((data ?? []).flatMap(({ id, schools }) => (schools ? [[id, schools] as const] : [])))
}
type SchoolName = { name_ru: string; name_kk: string | null; name_en: string | null }
type Schools = Map<string, SchoolName>
