// What every scheduled task gets, and how one failure is kept from taking the rest along: neither the other tasks of a tick,
// nor the other parts of a task, nor the next person in a list.
import 'server-only'
import type { Api } from 'grammy'
import type { createAdminClient } from '@/lib/supabase/admin'

export type Db = ReturnType<typeof createAdminClient>
export type Job = {
  /** With the secret key: a job works for the whole school. */
  db: Db
  /** null when this deployment has no bot: then nothing is claimed and nobody is written to. */
  api: Api | null
  now: Date
  /** Who has had today's one message that nobody asked for, in this tick. A second try could not know it from the database. */
  digested: Set<string>
}

/** One value of a notification's payload. The column holds any JSON, so nothing is taken for granted. */
export const fieldOf = (payload: unknown, name: string): unknown =>
  (payload as Record<string, unknown> | null | undefined)?.[name]

/** Which part failed and why. Never whom it was about: no id, name or path. */
export function logFailure(part: string, error: unknown): void {
  console.error({ scope: 'tick', part, error: error instanceof Error ? error.message : 'unknown' })
}

/** Runs every part, the later ones also when one before them fails, and then fails with the names of those that did. */
export async function runParts(task: string, parts: Record<string, () => Promise<unknown>>): Promise<void> {
  const failed: string[] = []
  for (const [name, run] of Object.entries(parts)) {
    try {
      await run()
    } catch (error) {
      logFailure(`${task}.${name}`, error)
      failed.push(name)
    }
  }
  if (failed.length > 0) throw new Error(`failed: ${failed.join(', ')}`)
}
