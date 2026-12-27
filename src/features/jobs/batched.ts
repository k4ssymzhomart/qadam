// The kinds that leave once a day, in one message per person (docs/01 §10.1 rules 4 and 5): «Для тебя» for students, new
// students and consents for the deputies. `claim_telegram_batch` never returns them.
import 'server-only'
import { translatorsFor, type Translators } from '@/features/notifications/translators'
import { everyRow } from '@/features/reviews/every-row'
import { STUDENT_GROUPS } from '@/features/telegram/groups'
import { messageFor } from '@/features/telegram/render'
import { appLink } from '@/features/telegram/send'
import type { ClaimedRow } from '@/features/telegram/types'
import type { Db, Job } from './job'
import { readActions, readHackathons } from './open-to'
import { readReaders, wants, writeTo, writeToEach, type Message, type Reader } from './readers'
import { placeFor, readCalls } from './recruiting'

export const FOR_STUDENTS: readonly string[] = STUDENT_GROUPS.forYou
export const FOR_STAFF: readonly string[] = ['membership.requested', 'consent.requested']

/** Older news is dropped, as in `claim_telegram_batch`. */
const FRESH = 48 * 3_600_000

export type BatchedRow = Pick<ClaimedRow, 'kind' | 'payload' | 'link'> & { id: string; user_id: string }

/** What still waits, the newest first */
export async function readPending(db: Db, kinds: readonly string[], now: Date): Promise<BatchedRow[]> {
  const rows = await everyRow('batched.pending', (from, to) =>
    db
      .from('notifications')
      .select('id, user_id, kind, payload, link')
      .in('kind', [...kinds])
      .eq('telegram_status', 'pending')
      .gte('created_at', new Date(now.getTime() - FRESH).toISOString())
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  )
  return rows.map((row) => ({ ...row, link: row.link ?? '/notifications' }))
}

/**
 * The ids that this process has marked. Two ticks at once may read the same rows; only one of them gets each. They count as
 * failed until `book` writes what became of them: when the process dies in between, nothing that never left is called sent.
 */
export async function claimRows(db: Db, rows: readonly { id: string }[], now: Date): Promise<string[]> {
  if (rows.length === 0) return []
  const ids = rows.map((row) => row.id)
  const { data, error } = await db
    .from('notifications')
    .update({ telegram_status: 'failed', telegram_sent_at: now.toISOString() })
    .in('id', ids)
    .eq('telegram_status', 'pending')
    .select('id')
  if (error) throw new Error(`batched.claim: ${error.code}`)
  return data.map((row) => row.id)
}

/**
 * A row can wait for a day. What was cancelled, closed or filled by now is no news to a student any more, nor is an action or a
 * team that they have joined already. Such a row is left to lapse.
 */
async function readNews(db: Db, pending: readonly BatchedRow[], now: Date) {
  const since = new Date(now.getTime() - FRESH)
  const waits = (kind: (typeof STUDENT_GROUPS.forYou)[number]) => pending.some((row) => row.kind === kind)
  const [actionsFor, hackathons, calls] = await Promise.all([
    waits('initiative.new') ? readActions(db, since, now) : () => [],
    waits('hackathon.registration_open') ? readHackathons(db, now) : [],
    // The place is older than the row by a day at most
    waits('team.recruiting') ? readCalls(db, new Date(since.getTime() - FRESH)) : [],
  ])
  return (student: Reader) => {
    const open = new Set([
      ...actionsFor(student).map(({ id }) => `/volunteer/${id}`),
      ...hackathons.map(({ id }) => `/hackathons/${id}`),
      ...calls.filter((call) => student.isMember && placeFor(call, student)).map(({ id }) => `/teams/${id}`),
    ])
    return ({ link }: BatchedRow) => open.has(link)
  }
}

/** One message for the rows of one person, the newest first */
export function batchedMessage(rows: readonly BatchedRow[], isStudent: boolean, words: Translators): Message {
  // Yesterday's number is not worth a line next to today's.
  if (!isStudent) return messageFor(latestOfEachKind(rows), words)
  const only = rows.length === 1 ? rows[0]! : null
  // «1 новая акция или команда» would be wrong for a hackathon: its own sentence stands there.
  if (only?.kind === 'hackathon.registration_open') return messageFor([only], words)
  return {
    text: words.telegram('forYou', { n: rows.length }),
    button: {
      text: words.telegram('open'),
      url: only ? appLink(only.link, only.kind) : appLink('/volunteer', 'merged'),
    },
  }
}
const latestOfEachKind = (rows: readonly BatchedRow[]) =>
  rows.filter((row, i) => rows.findIndex(({ kind }) => kind === row.kind) === i)

/** How many people were written to */
export async function sendBatchedRows({ db, api, now, digested }: Job, kinds: readonly string[]): Promise<number> {
  if (!api) return 0
  const [readers, pending] = await Promise.all([readReaders(db), readPending(db, kinds, now)])
  const newsFor = await readNews(db, pending, now)
  return writeToEach('batched', readers, async (reader) => {
    const isStudent = reader.role === 'student'
    // One message a day that they have not asked for (docs/01 §10.1 rule 4): what has come since then waits for tomorrow.
    if (isStudent && digested.has(reader.id)) return null
    const waiting = pending.filter((row) => row.user_id === reader.id && wants(reader, row.kind))
    if (waiting.length === 0) return null
    const mine = isStudent ? waiting.filter(newsFor(reader)) : waiting
    const claimed = await claimRows(db, mine, now)
    const rows = mine.filter((row) => claimed.includes(row.id))
    if (rows.length === 0) return null
    const message = batchedMessage(rows, isStudent, translatorsFor(reader.locale))
    const outcome = await writeTo({ db, api }, reader, message, claimed)
    if (isStudent && outcome.status !== 'pending') digested.add(reader.id)
    return outcome
  })
}
