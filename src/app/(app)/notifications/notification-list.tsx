'use client'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { NotificationItem } from '@/components/notifications/notification-item'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { markNotificationsRead } from '@/features/notifications/actions'
import type { NotificationGroup } from '@/features/notifications/types'
import { recheckUnread } from '@/features/notifications/unread'
import { useAct } from '@/lib/use-act'
import { MarkSeen } from './mark-seen'

const PANEL = 'notifications-panel'
const HEADING = { today: 'page.today', yesterday: 'page.yesterday', earlier: 'page.earlier' } as const

type Rows = { groups: NotificationGroup[]; unreadIds: string[] }
type NotificationListProps = {
  all: Rows
  /** What was unread when the page opened; may reach further back than `all` */
  unread: Rows
  /** The Telegram card, for people without a link */
  promo?: ReactNode
}

/**
 * Both segments come with the page: by the time «Непрочитанные» is pressed its rows are already marked, and asking
 * again would find none (P3-S22).
 */
export function NotificationList({ all, unread, promo }: NotificationListProps) {
  const t = useTranslations('notifications')
  const segment = useSearchParams().get('seg') === 'unread' ? 'unread' : 'all'
  const [pending, act] = useAct()
  const { groups, unreadIds } = segment === 'unread' ? unread : all

  if (all.groups.length === 0)
    return (
      <>
        {promo && <div className="px-page pt-2">{promo}</div>}
        <EmptyState art="bell" title={t('empty')} body={t('emptyBody')} className="px-page pt-10" />
      </>
    )

  const show = (next: string) =>
    window.history.replaceState(null, '', next === 'unread' ? '?seg=unread' : window.location.pathname)
  const markAll = () => act(() => markNotificationsRead(), { done: t('emptyUnread'), onOk: () => void recheckUnread() })

  return (
    <>
      <MarkSeen ids={unreadIds} />
      <div className="px-page pt-2">
        <SegmentedControl
          semantics="tabs"
          panelId={PANEL}
          aria-label={t('page.title')}
          value={segment}
          onChange={show}
          options={[
            { value: 'all', label: t('page.all'), testId: 'notifications-segment-all' },
            { value: 'unread', label: t('page.unread'), testId: 'notifications-segment-unread' },
          ]}
        />
      </div>
      {promo && <div className="px-page pt-4">{promo}</div>}
      <div role="tabpanel" id={PANEL} aria-labelledby={`${PANEL}-tab-${segment}`} data-testid="notifications-list">
        {groups.length === 0 && <EmptyState art="bell" title={t('emptyUnread')} className="px-page pt-10" />}
        {groups.map(({ key, rows }) => (
          <section key={key} className="pt-6">
            <h2 className="px-page pb-1 text-small-strong text-muted max-[359px]:px-page-sm">{t(HEADING[key])}</h2>
            <ul>
              {rows.map((row) => (
                <NotificationItem key={row.id} item={row} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {unread.unreadIds.length > 0 && (
        <div className="flex justify-center px-page pt-4">
          <Button variant="ghost" loading={pending} onClick={markAll} data-testid="notifications-mark-all">
            {t('page.markAll')}
          </Button>
        </div>
      )}
    </>
  )
}
