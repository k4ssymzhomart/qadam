'use client'
import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { ADMIN_POLL_MS } from '../../config'
import { liveStats } from '../../stats'
import type { LiveStats } from '../../types'
import { useLiveStats } from './use-live-stats'

type Live = { stats: LiveStats | null; stale: boolean }
const LiveContext = createContext<Live>({ stats: null, stale: false })
/** The newest numbers, for every card of the page */
export const useLive = () => useContext(LiveContext)

/**
 * Reads the rest of the page again before a decision: it may have been open for hours, and a colleague may have changed it.
 * Not while the network is away: a refresh that fails would leave the page.
 */
export function useReadAgain() {
  const router = useRouter()
  const { stale } = useLive()
  return () => {
    if (!stale) router.refresh()
  }
}

/** Whatever happens to a campaign moves one of these: a switch, a coordinator, a coupon, a scan, also one that was refused. */
const moment = (stats: LiveStats | null) =>
  stats &&
  JSON.stringify([
    stats.status,
    stats.mode,
    stats.state,
    stats.issuance_paused,
    stats.coordinators,
    stats.issued,
    stats.redeemed,
    stats.active,
    stats.per_coordinator.map(({ user_id, last_scan_at }) => [user_id, last_scan_at]),
  ])

type LiveCampaignProps = { campaignId: string; first: LiveStats | null; children: ReactNode }

/** One poll for the whole page (docs/04 §4.10). What only the server tells is read again when something has happened. */
export function LiveCampaign({ campaignId, first, children }: LiveCampaignProps) {
  const router = useRouter()
  const live = useLiveStats(campaignId, { every: ADMIN_POLL_MS, first, read: liveStats })
  const shown = moment(first)
  const now = moment(live.stats)
  useEffect(() => {
    if (now !== shown) router.refresh() // the last scans, the switches, the coordinators
  }, [now, shown, router])
  return <LiveContext value={live}>{children}</LiveContext>
}
