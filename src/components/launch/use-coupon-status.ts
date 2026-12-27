'use client'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useOnline } from '@/components/pwa/use-online'
import { CARD_POLL_MS, CARD_POLL_OFTEN_FOR_MS, CARD_POLL_SELDOM_MS } from '@/features/launch/config'
import type { CouponPage, CouponStatus } from '@/features/launch/types'
import { usePolling } from '@/lib/polling'
import { createClient } from '@/lib/supabase/client'
import { usePageVisible } from '@/lib/use-page-visible'

/** A question without an answer must not be the last one: on a crowded network some never come back. */
const ANSWER_WITHIN_MS = 8_000
/** The page itself takes a question back, on the way into the pocket or to another page: that says nothing about the network. */
const TAKEN_BACK = 'taken back'

type Row = { status: CouponStatus; redeemedAt: string | null; endsAt: string | null }
type CouponLive = Row & {
  /** No network, or the last question was not answered: what is shown is what this phone knows */
  offline: boolean
}

/** Often while somebody has just taken the phone out, seldom when it lies there (docs/04 §5.10 item 3). */
function usePace(): number {
  const visible = usePageVisible()
  const [often, setOften] = useState(true)
  useEffect(() => {
    if (!visible) return
    const timer = setTimeout(() => setOften(false), CARD_POLL_OFTEN_FOR_MS)
    return () => {
      clearTimeout(timer)
      setOften(true)
    }
  }, [visible])
  return often ? CARD_POLL_MS : CARD_POLL_SELDOM_MS
}

/**
 * The coupon as the database has it, asked again and again while it can still change. `ended`: the time is over, so the end
 * itself is asked for as well: an organiser may give the queue another half an hour.
 */
export function useCouponStatus(
  { serverNow, campaign, coupon }: CouponPage,
  isOver: (endsAt: string | null) => boolean,
) {
  const router = useRouter()
  const online = useOnline()
  // What was heard belongs to this answer of the server: a newer one, e.g. after a change of the language, knows better
  const [heard, setHeard] = useState<(Row & { since: string }) | null>(null)
  const [unanswered, setUnanswered] = useState(false)
  const known: Row =
    heard?.since === serverNow
      ? heard
      : { status: coupon.status, redeemedAt: coupon.redeemedAt, endsAt: campaign.window.redeem_ends_at }

  const asking = useRef<AbortController | null>(null)
  const readAgain = useRef<string | null>(null)

  async function ask() {
    const stop = new AbortController()
    asking.current = stop
    const silence = new Promise<null>((resolve) => stop.signal.addEventListener('abort', () => resolve(null)))
    const timer = setTimeout(() => stop.abort(), ANSWER_WITHIN_MS)
    const supabase = createClient()
    try {
      const answers = await Promise.race([
        silence,
        Promise.all([
          supabase
            .from('coupons')
            .select('status, redeemed_at')
            .eq('id', coupon.id)
            .abortSignal(stop.signal)
            .maybeSingle(),
          isOver(known.endsAt)
            ? supabase
                .from('campaigns')
                .select('redeem_ends_at')
                .eq('id', campaign.id)
                .abortSignal(stop.signal)
                .maybeSingle()
            : null,
        ]),
      ])
      if (stop.signal.reason === TAKEN_BACK) return
      const [mine, over] = answers ?? []
      if (mine?.data) {
        const { status, redeemed_at: redeemedAt } = mine.data
        const endsAt = over?.data ? over.data.redeem_ends_at : known.endsAt
        setUnanswered(false)
        if (status !== known.status || endsAt !== known.endsAt)
          setHeard({ since: serverNow, status, redeemedAt, endsAt })
        return
      }
      // While Auth is busy the phone has no valid token and asks like a guest, who sees no row: that says nothing either
      if (!mine || isAuthRetryableFetchError((await supabase.auth.getSession()).error)) return setUnanswered(true)
      setUnanswered(mine.error !== null)
      // The row is gone or no longer this person's: test coupons are deleted, somebody signed out in another tab
      const gone = mine.error === null || mine.status === 401 || mine.status === 403
      if (gone && readAgain.current !== serverNow) {
        readAgain.current = serverNow
        router.refresh()
      }
    } catch {
      setUnanswered(true)
    } finally {
      clearTimeout(timer)
    }
  }

  const pace = usePace()
  // A coupon that was cancelled by mistake is given back, often while its owner stands there with this page
  const refresh = usePolling(ask, { active: pace, void: CARD_POLL_SELDOM_MS, redeemed: null }[known.status])
  useEffect(() => {
    const takeBack = () => asking.current?.abort(TAKEN_BACK)
    const intoPocket = () => {
      if (document.visibilityState === 'hidden') takeBack()
    }
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', intoPocket)
    return () => {
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', intoPocket)
      takeBack()
    }
  }, [refresh])

  return { ...known, offline: known.status === 'active' && (!online || unanswered) } satisfies CouponLive
}
