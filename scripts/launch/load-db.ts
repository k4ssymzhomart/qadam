// What seed-load.ts and cleanup-load.ts share once a run is allowed: the client, the question on a hosted project, the
// synthetic people and the recount.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { createInterface } from 'node:readline'
import { parseEnv } from 'node:util'
import type { Database } from '../../src/lib/supabase/types'
import { checkRun, type LoadRun } from './load-guards'

export type Client = SupabaseClient<Database>
/** Access tokens and passwords of the synthetic people: git-ignored, read by the k6 scripts. */
export const OUT = 'tests/load/.out'

const script = basename(process.argv[1] ?? '', '.ts')
export const say = (line: string) => console.log(`${script}: ${line}`)
export function fail(message: string): never {
  console.error(`${script}: ${message}`)
  process.exit(1)
}

const options = { auth: { persistSession: false, autoRefreshToken: false } }
export function env(name: string): string {
  return process.env[name] || fail(`${name} is not set`)
}
export const clientWith = (run: LoadRun, key: string): Client => createClient<Database>(run.url, key, options)

/** The run and its client with the secret key. Refuses before anything is sent. */
export function openRun(name: 'seed-load' | 'cleanup-load'): { run: LoadRun; admin: Client } {
  const envFile = (target: string) => {
    const file = `.env.${target}.local`
    return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : null
  }
  const { run, refusal } = checkRun({ script: name, argv: process.argv.slice(2), env: process.env, envFile })
  if (!run) fail(refusal)
  return { run, admin: clientWith(run, env('SUPABASE_SECRET_KEY')) }
}

/** Says what will happen and where. On a hosted project it waits for "yes"; a closed terminal means no. */
export async function confirm(run: LoadRun, what: string) {
  say(`${what}, on ${run.target} → ${run.url}`)
  if (run.target === 'local') return
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise<string>((resolve) => {
    rl.once('close', () => resolve(''))
    rl.question('Type "yes" to continue: ', resolve)
  })
  rl.close()
  if (answer.trim() !== 'yes') fail('cancelled, nothing was changed')
}

type Answer = { error: { message: string } | null }
/** The answer when it went well; otherwise an error that names the step. */
export function done<A extends Answer>(step: string, answer: A): Extract<A, { error: null }> {
  if (answer.error) throw new Error(`${step}: ${answer.error.message}`)
  return answer as Extract<A, { error: null }> // no error, so it is the good half of the client's union
}

/** Ten requests at a time, results in the order of the list. */
export async function inTens<T, R>(list: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = []
  for (let i = 0; i < list.length; i += 10) results.push(...(await Promise.all(list.slice(i, i + 10).map(work))))
  return results
}
/** Ids travel in the address, so a filter takes a hundred at a time. */
export const hundreds = <T>(list: T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / 100) }, (_, i) => list.slice(i * 100, (i + 1) * 100))

/** Every account load-*@example.com. Nobody real can have one: example.com belongs to no one. */
export async function loadPeople(admin: Client): Promise<string[]> {
  const ids: string[] = []
  for (let page = 1, seen = 0; ; page++) {
    const { data } = done('list of accounts', await admin.auth.admin.listUsers({ page, perPage: 1000 }))
    ids.push(...data.users.filter((u) => /^load-[a-z0-9-]+@example\.com$/.test(u.email ?? '')).map((u) => u.id))
    seen += data.users.length
    if (!data.users.length || seen >= data.total) return ids
  }
}

/** Sets both counters by the counting rule (docs/04 §5.1). Counts again when somebody claims or scans meanwhile. */
export async function recount(admin: Client, campaignId: string): Promise<{ issued: number; redeemed: number }> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const { data: seen } = done(
      'campaign',
      await admin.from('campaigns').select('mode, issued_count, redeemed_count').eq('id', campaignId).single(),
    )
    const coupons = () =>
      admin
        .from('coupons')
        .select('id', { count: 'exact', head: true })
        .eq('campaign_id', campaignId)
        .eq('is_test', seen.mode === 'test')
    const issued = done('issued coupons', await coupons().neq('status', 'void')).count ?? 0
    const redeemed = done('redeemed coupons', await coupons().eq('status', 'redeemed')).count ?? 0
    const { data: written } = done(
      'counters',
      await admin
        .from('campaigns')
        .update({ issued_count: issued, redeemed_count: redeemed })
        .eq('id', campaignId)
        .eq('issued_count', seen.issued_count)
        .eq('redeemed_count', seen.redeemed_count)
        .select('id'),
    )
    if (written.length) return { issued, redeemed }
  }
  throw new Error('counters: somebody claims or scans all the time, run it again')
}
