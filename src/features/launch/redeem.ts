// One scan is one question to the database, and the same question again when no answer came (docs/04 §5.9, rules 7 and 8).
// Nothing here is ever green by itself: only a row of `redeem_coupon` says so. When the coupon was used and the answer got
// lost, the next attempt reads «already used, by me, a moment ago», and `screenFor` shows that as «Уже выдано тобой».
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { REDEEM_ATTEMPTS, REDEEM_TIMEOUT_MS, RETRY_BACKOFF_MS, TIMES_TIMEOUT_MS } from './config'
import type { RedeemRow } from './scan-contract'

/** The browser client; a test passes the two parts that are used */
export type RedeemClient = Pick<SupabaseClient<Database>, 'rpc' | 'auth' | 'from'>
/** ISO; when a campaign takes coupons */
export type RedeemTimes = { startsAt: string | null; endsAt: string | null }
export type RedeemAnswer =
  /** `ms` is what the volunteer has waited, all attempts together; `times` only before the start and after the end */
  | { kind: 'row'; row: RedeemRow; ms: number; times?: RedeemTimes | null }
  /** Too many scans in a minute: `slowDown` */
  | { kind: 'rateLimited' }
  /** Nobody knows whether the coupon was used: neither green nor red, the same value may be asked again */
  | { kind: 'timeout' }
  /** → `/login?next=/scan` */
  | { kind: 'signedOut' }
export type RedeemOptions = {
  /** 1, 2, 3, at the start of each attempt */
  onAttempt?: (attempt: number) => void
  /** The page is left: no further attempt, the answer is `timeout` */
  signal?: AbortSignal
}

/** `null` when it failed, when the time is over or when the page is left. What comes after that is heard by nobody. */
function within<T>(ms: number, work: (stop: AbortSignal) => PromiseLike<T>, left?: AbortSignal): Promise<T | null> {
  return new Promise((resolve) => {
    const stop = new AbortController()
    const finish = (value: T | null) => {
      clearTimeout(timer)
      left?.removeEventListener('abort', giveUp)
      resolve(value)
    }
    const giveUp = () => {
      stop.abort()
      finish(null)
    }
    const timer = setTimeout(giveUp, ms)
    if (left?.aborted) return giveUp()
    left?.addEventListener('abort', giveUp)
    void (async () => work(stop.signal))().then(finish, () => finish(null))
  })
}
const wait = (ms: number, left?: AbortSignal) => within(ms, () => new Promise<never>(() => {}), left)

type Refusal = { status: number; error: { message: string; code?: string } | null }
const tooMany = ({ status, error }: Refusal) =>
  status === 429 || error?.code === 'PT429' || error?.message === 'rate_limited'
/** The phone was locked and the token has run out, or somebody has signed out in another tab */
const noSession = ({ status, error }: Refusal) =>
  status === 401 || error?.code === 'PGRST301' || error?.message === 'not_authenticated'

/**
 * Asks for a new token; `false` only when the session is over for certain. No network, a busy server or another tab that was
 * faster say nothing about the session, and nobody is signed out in the middle of a queue because of them.
 */
async function renew(supabase: RedeemClient, left?: AbortSignal): Promise<boolean> {
  const answer = await within(REDEEM_TIMEOUT_MS, () => supabase.auth.refreshSession(), left)
  if (!answer) return true
  const { data, error } = answer
  if (!error) return data.session !== null
  const refused = error.name === 'AuthApiError' && (error.status ?? 0) < 500 && error.status !== 429
  return !(refused || error.name === 'AuthSessionMissingError')
}

/**
 * When this campaign takes coupons now. The page of the scanner may be hours old, and whoever stands in the queue must not be
 * sent away with an hour that the organiser has moved since. No answer: `null`, and no hour is named.
 */
async function timesNow(supabase: RedeemClient, campaignId: string, left?: AbortSignal): Promise<RedeemTimes | null> {
  const answer = await within(
    TIMES_TIMEOUT_MS,
    (stop) =>
      supabase
        .from('campaigns')
        .select('redeem_starts_at, redeem_ends_at')
        .eq('id', campaignId)
        .abortSignal(stop)
        .maybeSingle(),
    left,
  )
  return answer?.data ? { startsAt: answer.data.redeem_starts_at, endsAt: answer.data.redeem_ends_at } : null
}

/** Redeems a coupon by its token or backup code (`readScan(text).value`), 3 × 8 s at most. Never throws. */
export async function redeemWithRetry(
  supabase: RedeemClient,
  value: string,
  { onAttempt, signal }: RedeemOptions = {},
): Promise<RedeemAnswer> {
  const from = performance.now()
  for (let attempt = 1; !signal?.aborted; attempt++) {
    onAttempt?.(attempt)
    const answer = await within(
      REDEEM_TIMEOUT_MS,
      (stop) => supabase.rpc('redeem_coupon', { p_token: value }).abortSignal(stop),
      signal,
    )
    // The generated type knows neither the nulls nor the words of `reason`
    const row = (answer?.data as RedeemRow[] | null | undefined)?.[0]
    if (row) {
      const ms = Math.round(performance.now() - from)
      const dated = row.reason === 'not_started' || row.reason === 'ended'
      return {
        kind: 'row',
        row,
        ms,
        ...(dated && row.campaign_id && { times: await timesNow(supabase, row.campaign_id, signal) }),
      }
    }
    if (answer && tooMany(answer)) return { kind: 'rateLimited' }

    const last = attempt >= REDEEM_ATTEMPTS
    const pause = last ? null : wait(RETRY_BACKOFF_MS[attempt - 1] ?? 0, signal)
    if (answer && noSession(answer) && !(await renew(supabase, signal))) return { kind: 'signedOut' }
    if (last) break
    await pause
  }
  return { kind: 'timeout' }
}
