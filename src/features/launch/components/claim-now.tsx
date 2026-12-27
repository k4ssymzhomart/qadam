'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { CouponStateView } from '@/components/launch/coupon-state'
import { useServerClock } from '@/components/launch/use-server-clock'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { usePolling } from '@/lib/polling'
import { claimNow } from '../go-actions'
import { CLAIM_RETRIES, CLAIM_RETRY_FROM_MS, CLAIM_RETRY_TO_MS, START_POLL_MS } from '../config'
import { formatLeft } from '../time'
import type { ClaimResult, CouponStateValues } from '../types'
import { RefusalView } from './refusal-view'
import { usePostForm, useSlow } from './use-post-form'

type ClaimNowProps = {
  /** The campaign */
  slug: string
  /** ISO, the server's time when the page was made */
  serverNow: string
  /** `registration_starts_at`, ISO. While it is ahead the page counts down; without it, or when it has passed, it asks at once. */
  opensAt: string | null
  /** The words of `not_started`, for the countdown */
  values: CouponStateValues
  /** `h1` on a page of its own, `h2` under the title of a page */
  headingLevel?: 'h1' | 'h2'
  /** A line below: whose account this is, and the way out of it */
  account?: ReactNode
}

/**
 * «Готовим купон…» (docs/04 §3.8), white on violet: for somebody who may get a coupon and has none yet. Opening a page
 * issues nothing, so this form posts itself as soon as the page is there, or when the campaign begins. A coupon answers
 * with a redirect to `/me/coupon`. Without scripts the button does the same.
 */
export function ClaimNow(props: ClaimNowProps) {
  // The key: read again, the page begins anew. The action: why here and not in `Claim`, see `usePostForm`.
  return <Claim key={props.serverNow} action={claimNow.bind(null, props.slug)} {...props} />
}

const lost = (): ClaimResult => ({ retry: true })
/** Three hundred phones must not come back in the same second. */
const aMoment = () => CLAIM_RETRY_FROM_MS + Math.random() * (CLAIM_RETRY_TO_MS - CLAIM_RETRY_FROM_MS)

type ClaimProps = ClaimNowProps & { action: () => Promise<ClaimResult> }
function Claim({ action, slug, serverNow, opensAt, values, headingLevel: Heading = 'h1', account }: ClaimProps) {
  const t = useTranslations('launch.go')
  const profile = useTranslations('launch.profile')
  const ui = useTranslations('ui')
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const { formAction, answer, sending, send } = usePostForm(action, { made: serverNow, lost })
  const slow = useSlow(sending)

  const left = useCountdown(serverNow, opensAt)
  const waiting = left > 0
  const [early] = useState(waiting)
  const [posted] = useState(answer !== null) // sent without scripts, and the page has come back with the answer
  const [asked, setAsked] = useState(posted)
  const [tries, setTries] = useState(0)
  const busy = answer?.retry === true
  const failed = busy && !sending && tries >= CLAIM_RETRIES

  // Once by itself, after a countdown with a moment in between; three more times when the server or the network was busy
  const asks = !waiting && !sending && !failed && (!asked || busy)
  useEffect(() => {
    if (!asks) return
    const timer = setTimeout(
      () => {
        setAsked(true)
        if (asked) setTries((n) => n + 1)
        form.current?.requestSubmit()
      },
      asked || early ? aMoment() : 0,
    )
    return () => clearTimeout(timer)
  }, [asks, asked, early])

  // The organiser has moved the start: the page is read again for the new time. Earlier: a phone that counts down asks for it.
  usePolling(
    async () => {
      if (opensAt && (await wasMoved(slug, opensAt))) router.refresh()
    },
    waiting ? START_POLL_MS : null,
  )
  // Later: the claim is refused.
  const refused = answer && !answer.retry ? answer : null
  const tooEarly = refused?.state === 'not_started'
  useEffect(() => {
    if (!tooEarly) return
    const timer = setTimeout(() => router.refresh(), aMoment())
    return () => clearTimeout(timer)
  }, [tooEarly, router])

  if (waiting || tooEarly)
    return (
      <div data-testid="go-claiming" data-phase="countdown" className={COLUMN}>
        <CouponStateView state="not_started" values={refused?.values ?? values} headingLevel={Heading} />
        {waiting && (
          <p role="timer" className="text-heading tabular-nums">
            {t('opensIn', { left: formatLeft(left) })}
          </p>
        )}
        {account}
      </div>
    )
  if (refused)
    return <RefusalView state={refused.state} values={refused.values} headingLevel={Heading} account={account} />
  return (
    <form
      ref={form}
      action={formAction}
      onSubmit={(event) => {
        event.preventDefault()
        if (failed) setTries(0)
        void send(new FormData(event.currentTarget))
      }}
      data-testid="go-claiming"
      data-phase={failed ? 'failed' : 'asking'}
      className={COLUMN}
    >
      <div className="my-auto flex w-full flex-col items-center gap-6">
        {!failed && <Spinner tone="onColor" />}
        <div role="status" className="flex w-full flex-col gap-3">
          <Heading className="text-title wrap-break-word">{t(failed ? 'claimFailed' : 'claiming')}</Heading>
          {!failed && (busy || slow) && <p className="text-body">{t(slow ? 'slow' : 'busy')}</p>}
        </div>
      </div>
      {/* Until the scripts are there it is the only way: it comes when they take long, and again after a busy server */}
      <Button
        type="submit"
        variant="white"
        block
        style={failed ? undefined : { animationDelay: '2s' }}
        className={failed ? undefined : sending || (asked && !posted) ? 'invisible' : 'animate-fade-in'}
      >
        {failed ? ui('retry') : profile('submit')}
      </Button>
      {account}
    </form>
  )
}

async function wasMoved(slug: string, opensAt: string): Promise<boolean> {
  const { createClient } = await import('@/lib/supabase/client') // `/go` loads without it, and few people wait here
  const { data } = await createClient()
    .from('campaigns')
    .select('registration_starts_at')
    .eq('slug', slug)
    .maybeSingle()
  return data !== null && Date.parse(data.registration_starts_at ?? '') !== Date.parse(opensAt)
}

const COLUMN = '@container flex w-full grow flex-col items-center gap-6 text-center md:grow-0'

/** Whole seconds until the start, by the clock of the server; 0 when there is nothing to wait for */
function useCountdown(serverNow: string, opensAt: string | null): number {
  const clock = useServerClock(serverNow)
  const leftAt = (now: Date) => (opensAt ? Math.max(0, Math.ceil((Date.parse(opensAt) - now.getTime()) / 1000)) : 0)
  return useSyncExternalStore(
    clock.subscribe,
    () => leftAt(clock.now()),
    () => leftAt(new Date(serverNow)),
  )
}
