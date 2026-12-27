'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { MinuteChart } from '@/components/launch/minute-chart'
import { BentoCard } from '@/components/shell/bento-grid'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { LiveCounter } from '@/components/ui/live-counter'
import { Notice } from '@/components/ui/notice'
import { ProgressBar } from '@/components/ui/progress-bar'
import { Tag } from '@/components/ui/tag'
import type { CampaignScan, LiveStats } from '../../types'
import { ScanTag } from '../scan-tag'
import { useLive } from './live-campaign'

const GRID = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] items-start gap-x-4 gap-y-5'
const MINUTES = 5
const SOURCES = ['screen', 'poster', 'link', 'inapp', 'unknown'] as const

/** «Живая статистика» (P6-S5, docs/04 §12.2) [F5.3]: the numbers of the last poll, and the last scans without a holder. */
export function StatsCard({ scans }: { scans: CampaignScan[] }) {
  const t = useTranslations()
  const { stats, stale } = useLive()
  return (
    <BentoCard span={8} title={t('launch.admin.cardStats')} className="md:col-span-2" data-testid="campaign-live-stats">
      {stale && (
        <Notice tone="warning" data-testid="campaign-stale">
          {t('launch.screen.stale')}
        </Notice>
      )}
      <Numbers stats={stats} />
      {stats && <MinuteChart rows={stats.issued_per_minute} now={stats.server_time} />}
      <LastScans scans={scans} />
    </BentoCard>
  )
}

function Numbers({ stats }: { stats: LiveStats | null }) {
  const t = useTranslations('launch.stats')
  const tShift = useTranslations('launch.shift')
  const perMinute = (n: number | undefined) => (n === undefined ? null : Math.round(n / MINUTES))
  const whole = (n: number | null | undefined) => (n === null || n === undefined ? null : Math.round(n))
  const { max = null, issued = 0 } = stats ?? {}
  const by = (group: Record<string, number>, key: string) => group[key] ?? 0
  const sources = {
    screen: t('sourceScreen'),
    poster: t('sourcePoster'),
    link: t('sourceLink'),
    inapp: t('sourceInapp'),
    unknown: t('sourceUnknown'),
  }
  return (
    <>
      <div className={GRID}>
        <LiveCounter aria-live="polite" value={stats?.new_accounts ?? null} label={t('registered')} />
        <LiveCounter aria-live="polite" value={stats?.issued ?? null} label={tShift('issued')} />
        <LiveCounter aria-live="polite" value={stats?.redeemed ?? null} label={t('redeemed')} />
        <LiveCounter aria-live="polite" value={stats?.blocked_repeats ?? null} label={t('blocked')} />
        <LiveCounter aria-live="polite" value={perMinute(stats?.scans_5m)} label={t('scansPerMin')} />
      </div>
      {max !== null && (
        <div className="flex flex-col gap-1.5">
          <p className="text-label text-muted">{t('issued', { n: issued, max })}</p>
          <ProgressBar value={issued} max={max} label={t('issued', { n: issued, max })} />
        </div>
      )}
      {stats && (
        <>
          <div className={GRID}>
            {stats.remaining !== null && <LiveCounter value={stats.remaining} label={t('remaining')} />}
            <LiveCounter
              value={issued > 0 ? Math.round((stats.redeemed / issued) * 100) : null}
              suffix={issued > 0 ? '%' : undefined}
              label={t('rate')}
            />
            <LiveCounter value={perMinute(stats.redeemed_last_5m)} label={t('throughput')} />
            <LiveCounter value={stats.unknown_codes} label={t('unknown')} />
          </div>
          <div>
            <ListRow variant="summary" label={t('latency')} value={<Latency stats={stats} />} />
            <ListRow
              variant="summary"
              label={t('ttc')}
              value={
                stats.time_to_coupon_ms_p50 === null
                  ? '—'
                  : t('seconds', { n: whole(stats.time_to_coupon_ms_p50 / 1000)! })
              }
            />
            <ListRow
              variant="summary"
              label={t('provider')}
              value={`${by(stats.by_provider, 'google')} / ${by(stats.by_provider, 'email')}`}
            />
            <ListRow
              variant="summary"
              label={t('source')}
              value={
                SOURCES.filter((source) => by(stats.by_source, source) > 0)
                  .map((source) => `${sources[source]} ${by(stats.by_source, source)}`)
                  .join(' · ') || '—'
              }
            />
          </div>
        </>
      )}
    </>
  )
}

function Latency({ stats: { scan_ms_p50: p50, scan_ms_p95: p95 } }: { stats: LiveStats }) {
  const t = useTranslations()
  if (p50 === null || p95 === null) return '—'
  return t('launch.scan.latency', { ms: `${Math.round(p50)} / ${Math.round(p95)}` })
}

const AT_FIRST = 5
const screenOf = ({ result, reason, selfRepeat }: CampaignScan) => {
  switch (result) {
    case 'redeemed':
      return 'valid'
    case 'already_used':
      return selfRepeat ? 'givenByYou' : 'used'
    case 'invalid':
      return reason === 'void' ? 'void' : 'unknown'
    case 'campaign_closed':
      return 'closed'
    case 'not_authorized':
      return 'noAccess'
  }
}

/** Time, result and scanner. Whose coupon it was is not even in the data (docs/04 §4.10). */
function LastScans({ scans }: { scans: CampaignScan[] }) {
  const t = useTranslations()
  const [all, setAll] = useState(false)
  return (
    <div data-testid="campaign-last-scans">
      <h3 className="text-body-strong">{t('launch.shift.recent')}</h3>
      {scans.length === 0 ? (
        <p className="py-3 text-body text-muted">{t('launch.shift.recentEmpty')}</p>
      ) : (
        <ul>
          {(all ? scans : scans.slice(0, AT_FIRST)).map((scan) => (
            <ListRow
              key={scan.id}
              as="li"
              data-id={scan.id}
              data-testid="campaign-scan"
              label={<span className="tabular-nums">{scan.time}</span>}
              sublabel={scan.by && t('launch.result.usedBy', { coordinator: scan.by })}
              trailing="tag"
              trailingContent={
                <span className="flex flex-wrap gap-1.5">
                  {scan.isTest && <Tag tone="quiet" label={t('launch.result.test')} />}
                  <ScanTag screen={screenOf(scan)} mine={false} />
                </span>
              }
            />
          ))}
        </ul>
      )}
      {!all && scans.length > AT_FIRST && (
        <Button variant="soft" size="sm" className="mt-3" onClick={() => setAll(true)}>
          {t('ui.showMore')}
        </Button>
      )}
    </div>
  )
}
