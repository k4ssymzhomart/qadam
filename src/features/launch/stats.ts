// `campaign_live_stats` answers with jsonb: everything to the people who run the campaign, a few numbers to its coordinators,
// null to anybody else. The database builds it, so only the kind of the answer is looked at. For the polls of the browser too.
import type { Json } from '@/lib/supabase/types'
import type { CoordinatorStats, LiveStats, PresenterStats } from './types'

const isPayload = (data: Json | null | undefined) =>
  data !== null && typeof data === 'object' && !Array.isArray(data) && 'issued' in data

/** For the scanner: what everybody who may ask gets */
export const coordinatorStats = (data: Json | null | undefined): CoordinatorStats | null =>
  isPayload(data) ? (data as unknown as CoordinatorStats) : null

/** For the pages of the campaign; null also when the right to run it has gone meanwhile */
export const liveStats = (data: Json | null | undefined): LiveStats | null =>
  isPayload(data) && 'state' in (data as object) ? (data as unknown as LiveStats) : null

/** The big screen gets numbers and nobody's name. */
export const presenterStats = (stats: LiveStats): PresenterStats => ({
  state: stats.state,
  mode: stats.mode,
  new_accounts: stats.new_accounts,
  issued: stats.issued,
  redeemed: stats.redeemed,
  max: stats.max,
  remaining: stats.remaining,
  blocked_repeats: stats.blocked_repeats,
  server_time: stats.server_time,
})
