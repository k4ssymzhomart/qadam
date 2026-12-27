'use client'
import { useTranslations } from 'next-intl'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { SectionHeader } from '@/components/ui/section-header'
import { Sheet } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { SummaryCard } from '@/components/ui/summary-card'
import type { ResultScreen } from '../scan-contract'
import { formatClock } from '../time'
import type { CoordinatorStats } from '../types'
import { ScanTag } from './scan-tag'

/** One scan of this visit, from the memory of the page. No holder: a list of who ate what is nobody's business. */
export type RecentScan = {
  id: number
  at: Date
  screen: ResultScreen
  /** A redemption that counts in the numbers above: `redeemed_at` */
  countedAt: string | null
}

type ShiftSheetProps = {
  open: boolean
  onClose: () => void
  /** `null` until the first numbers have come */
  stats: CoordinatorStats | null
  /** The newest first */
  recent: readonly RecentScan[]
}

/** «Моя смена» (P6-S17, docs/04 §4.9): what this volunteer has handed out, and how the buffet is doing. */
export function ShiftSheet({ open, onClose, stats, recent }: ShiftSheetProps) {
  const t = useTranslations('launch.shift')
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="tall"
      reading
      title={t('title')}
      footer={
        <Button block onClick={onClose} data-testid="scan-shift-back">
          {t('back')}
        </Button>
      }
      data-testid="scan-shift-sheet"
    >
      {stats ? (
        <SummaryCard
          value={stats.my_redeemed}
          unit=""
          label={t('mine')}
          progress={{
            value: stats.redeemed,
            max: stats.issued,
            caption: t('progress', { redeemed: stats.redeemed, issued: stats.issued }),
          }}
          stats={[
            { label: t('total'), value: stats.redeemed },
            { label: t('issued'), value: stats.issued },
            { label: t('blocked'), value: stats.blocked_repeats },
          ]}
          data-testid="scan-shift-numbers"
        />
      ) : (
        <Skeleton variant="card" cardHeight={190} />
      )}
      {stats && stats.per_coordinator.length > 0 && (
        <section>
          <SectionHeader title={t('team')} />
          <ul data-testid="scan-shift-team">
            {stats.per_coordinator.map(({ name, redeemed }, i) => (
              <ListRow
                key={i}
                as="li"
                leading={<Avatar name={name} size={40} decorative className="bg-lilac text-violet-press" />}
                label={name}
                value={<span className="tabular-nums">{redeemed}</span>}
              />
            ))}
          </ul>
        </section>
      )}
      <section>
        <SectionHeader title={t('recent')} />
        {recent.length === 0 ? (
          <p className="text-body text-muted">{t('recentEmpty')}</p>
        ) : (
          <ul data-testid="scan-shift-recent">
            {recent.map(({ id, at, screen }) => (
              <ListRow
                key={id}
                as="li"
                label={<span className="tabular-nums">{formatClock(at)}</span>}
                trailing="tag"
                trailingContent={<ScanTag screen={screen} />}
              />
            ))}
          </ul>
        )}
      </section>
    </Sheet>
  )
}
