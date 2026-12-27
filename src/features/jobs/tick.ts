// The scheduled tasks (docs/03 §12.7, P7 §5.9): which there are, when each may run, and how one tick goes through them.
import 'server-only'
import type { Api } from 'grammy'
import { RETENTION_IN_TICK } from '@/features/admin/tick-config'
import { flushTelegram } from '@/features/notifications/telegram-fanout'
import { almatyClock } from '@/lib/almaty'
import { FOR_STAFF, FOR_STUDENTS, sendBatchedRows } from './batched'
import { deleteRequestedAccounts } from './deletion'
import { sendStaffDigests, sendStudentDigests } from './digest'
import { escalateDisputes } from './disputes'
import { always, inTheEvening, onSundayEvening, outsideQuietHours, type Gate } from './gates'
import { logFailure, runParts, type Db, type Job } from './job'
import { nudgeStaff } from './nudges'
import { removeOrphans } from './orphans'
import { announceCalls } from './recruiting'
import { remind } from './reminders'

export type Task = {
  name: string
  /** The shortest time between two runs, counted by the database (`claim_job`) */
  every: string
  gate: Gate
  run: (job: Job) => Promise<unknown>
}

const check = (error: { code: string } | null) => {
  if (error) throw new Error(`database: ${error.code}`)
}

/**
 * In this order, the most urgent first. Every task can be repeated: it looks up what is done already. That is why a tick may
 * try a failed one again, and why nothing is lost when it is killed in the middle.
 */
export const TASKS: readonly Task[] = [
  {
    // A free Supabase project falls asleep after a week without a request.
    name: 'keepalive',
    every: '1 minute',
    gate: always,
    run: async ({ db }) => check((await db.from('schools').select('id').limit(1)).error),
  },
  {
    name: 'telegram_flush',
    every: '1 minute',
    gate: outsideQuietHours,
    run: () => flushTelegram({ budgetMs: 120_000 }),
  },
  {
    name: 'account_deletion',
    every: '20 hours',
    gate: always,
    run: ({ db, now }) => deleteRequestedAccounts(db, now),
  },
  {
    name: 'retention',
    every: '20 hours',
    gate: () => RETENTION_IN_TICK,
    run: async ({ db }) => check((await db.rpc('run_retention')).error),
  },
  {
    name: 'orphans',
    every: '20 hours',
    gate: always,
    run: ({ db, now }) => removeOrphans(db, now),
  },
  {
    name: 'staff_nudges',
    every: '20 hours',
    gate: outsideQuietHours,
    run: (job) =>
      runParts('staff_nudges', {
        rows: () => nudgeStaff(job.db, job.now),
        disputes: () => escalateDisputes(job.db, job.now),
        messages: () => sendBatchedRows(job, FOR_STAFF),
      }),
  },
  {
    name: 'evening',
    every: '20 hours',
    gate: inTheEvening,
    run: (job) =>
      runParts('evening', {
        reminders: () => remind(job.db, 'day_before', job.now),
        recruiting: () => announceCalls(job.db, job.now),
        // On Sunday the digest says the same and more, so it goes first and the rest follows after it.
        for_you: async () => onSundayEvening(almatyClock(job.now)) || sendBatchedRows(job, FOR_STUDENTS),
      }),
  },
  {
    name: 'reminders_2h',
    every: '10 minutes',
    gate: outsideQuietHours,
    run: ({ db, now }) => remind(db, '2h', now),
  },
  {
    name: 'digest',
    every: '6 days',
    gate: onSundayEvening,
    run: (job) =>
      runParts('digest', {
        students: async () => {
          await sendStudentDigests(job)
          // For those who got no digest: it is switched off, or it had nothing to say. When the digests fail it is not known yet who
          // that is: the second try asks again, and else the rows go out on Monday evening.
          await sendBatchedRows(job, FOR_STUDENTS)
        },
        staff: () => sendStaffDigests(job),
      }),
  },
]

export type TickResult = { ran: string[]; skipped: string[]; failed: string[] }

/** `maxDuration` of the route is 300 s. What cannot begin in time is not claimed, so the next tick does it. */
const LAST_START_MS = 200_000
const LAST_FLUSH_MS = 60_000

export async function runTick({
  db,
  api,
  clock = () => new Date(),
  tasks = TASKS,
}: {
  db: Db
  api: Api | null
  clock?: () => Date
  tasks?: readonly Task[]
}): Promise<TickResult> {
  const begun = performance.now()
  const isLate = () => performance.now() - begun > LAST_START_MS
  const digested = new Set<string>()
  const result: TickResult = { ran: [], skipped: [], failed: [] }

  /** One failing task never stops the next one. */
  async function succeeds(name: string, run: () => Promise<unknown>): Promise<boolean> {
    try {
      await run()
      return true
    } catch (error) {
      logFailure(name, error)
      return false
    }
  }
  const start = (task: Task) => succeeds(task.name, () => task.run({ db, api, now: clock(), digested }))

  const again: Task[] = []
  for (const task of tasks) {
    // The gate comes first: a claim that is not used would hold the task back for its whole interval.
    if (isLate() || !task.gate(almatyClock(clock()))) {
      result.skipped.push(task.name)
      continue
    }
    const { data: isOurs, error } = await db.rpc('claim_job', { p_task: task.name, p_every: task.every })
    if (error) {
      logFailure(`${task.name}.claim`, new Error(error.code))
      result.failed.push(task.name)
    } else if (!isOurs) result.skipped.push(task.name)
    else if (await start(task)) result.ran.push(task.name)
    else again.push(task)
  }

  // Their claim is spent and the next run would be tomorrow, so what has failed gets a second chance now.
  for (const task of again) result[!isLate() && (await start(task)) ? 'ran' : 'failed'].push(task.name)

  // What the tasks have just written should not wait for the next tick. Every row is claimed on its own, so this needs none.
  if (result.ran.length > 0 && !isLate() && outsideQuietHours(almatyClock(clock())))
    if (!(await succeeds('telegram_flush', () => flushTelegram({ budgetMs: LAST_FLUSH_MS }))))
      result.failed.push('telegram_flush')
  return result
}
