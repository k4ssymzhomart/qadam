'use client'
import { useEffect, useRef, useState } from 'react'
import { usePolling } from '@/lib/polling'
import { createClient } from '@/lib/supabase/client'
import type { Json } from '@/lib/supabase/types'
import { usePageVisible } from '@/lib/use-page-visible'
import { STALE_AFTER_MS } from '../../config'

/** A question without an answer must not be the last one: in a full hall some never come back. */
const ANSWER_WITHIN_MS = 8_000

type Timed = { server_time: string }
const newer = <T extends Timed>(a: T | null, b: T | null) =>
  a && b ? (Date.parse(a.server_time) > Date.parse(b.server_time) ? a : b) : (a ?? b)

type LiveStatsOptions<T> = {
  every: number
  /** What the server knew when it made the page */
  first: T | null
  read: (data: Json | null) => T | null
  /** Each new answer with the one before it */
  onAnswer?: (now: T, before: T | null) => void
}

/**
 * `campaign_live_stats`, asked again and again while the page is in sight (docs/04 §4.1, §4.10). The last numbers stay when
 * no answer comes; after ten seconds without one `stale` says so. Nothing else on the page depends on the network, so it
 * can stay open for a day.
 */
export function useLiveStats<T extends Timed>(
  campaignId: string,
  { every, first, read, onAnswer }: LiveStatsOptions<T>,
): { stats: T | null; stale: boolean } {
  const [heard, setHeard] = useState<T | null>(null)
  const [answers, setAnswers] = useState(0)
  const [stale, setStale] = useState(false)
  const asking = useRef<AbortController | null>(null)

  async function ask() {
    const stop = new AbortController()
    asking.current = stop
    const silence = new Promise<null>((resolve) => stop.signal.addEventListener('abort', () => resolve(null)))
    const timer = setTimeout(() => stop.abort(), ANSWER_WITHIN_MS)
    try {
      const answer = await Promise.race([
        silence,
        createClient().rpc('campaign_live_stats', { p_campaign_id: campaignId }).abortSignal(stop.signal),
      ])
      // Also without numbers when somebody has signed out here, or may no longer run the campaign
      const stats = read(answer?.data ?? null)
      if (!stats) return
      onAnswer?.(stats, newer(heard, first))
      setHeard(stats)
      setAnswers((n) => n + 1)
      setStale(false)
    } finally {
      clearTimeout(timer)
    }
  }
  const refresh = usePolling(ask, every)

  const visible = usePageVisible()
  useEffect(() => {
    if (!visible) return
    const timer = setTimeout(() => setStale(true), STALE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [visible, answers])

  useEffect(() => {
    const giveUp = () => {
      if (document.visibilityState === 'hidden') asking.current?.abort()
    }
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', giveUp)
    return () => {
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', giveUp)
      asking.current?.abort()
    }
  }, [refresh])

  return { stats: newer(heard, first), stale }
}
