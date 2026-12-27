import { isAuthRetryableFetchError, type JwtPayload, type SupabaseClient } from '@supabase/supabase-js'

/** Time for three more tries when Auth is busy (`authFetch`). By itself the library goes on for half a minute. */
const WAIT_FOR_AUTH_MS = 10_000

/**
 * Who asks. `null`: signed out. `undefined`: Auth did not answer in time, which says nothing about the person. Nobody may be
 * sent to /login for that: the phone forgets there what it has kept, a coupon for the queue for example.
 */
export async function readClaims(supabase: Pick<SupabaseClient, 'auth'>): Promise<JwtPayload | null | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_FOR_AUTH_MS)
  })
  const answer = await Promise.race([supabase.auth.getClaims(), late])
  clearTimeout(timer)
  if (!answer) return undefined
  return answer.data?.claims ?? (isAuthRetryableFetchError(answer.error) ? undefined : null)
}
