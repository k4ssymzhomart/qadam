'use client'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { isStandalone } from '@/components/pwa/install-store'
import { Art } from '@/components/ui/art'
import { VisuallyHidden } from '@/components/ui/visually-hidden'
import { trackClientEvent } from '@/features/analytics/actions'
import type { NotificationRow } from '@/features/notifications/types'
import { cn } from '@/lib/cn'

type NotificationItemProps = { item: NotificationRow; as?: 'li' | 'div' }

const ROW = 'flex min-h-18 items-start gap-3.5 px-page py-3 max-[359px]:px-page-sm'

/** One line of /notifications (docs/02 §5.7.12), full-bleed. Without a place to go it is only text. */
export function NotificationItem({ item, as: Root = 'li' }: NotificationItemProps) {
  const t = useTranslations('ui')
  const { id, kind, art, title, body, timeLabel, unread, href } = item
  const content = (
    <>
      <Art name={art} size={40} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className={cn('min-w-0 flex-[1_1_9rem] wrap-break-word', unread ? 'text-body-strong' : 'text-body')}>
            {unread && <VisuallyHidden>{t('newPrefix')}</VisuallyHidden>} {title}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-small text-muted tabular-nums">
            {unread && <span aria-hidden="true" data-unread-dot className="size-2 rounded-full bg-violet" />}
            {timeLabel}
          </span>
        </span>
        {body && <span className="line-clamp-2 text-label text-muted wrap-break-word">{body}</span>}
      </span>
    </>
  )
  return (
    <Root data-testid="notification-item" data-id={id} data-unread={unread || undefined}>
      {href ? (
        <Link
          href={href}
          // the kind only, never the words or the address (docs/01 §12.1)
          onClick={() =>
            void trackClientEvent('notification_opened', { channel: 'in_app', type: kind }, isStandalone())
          }
          className={cn(
            ROW,
            'transition-colors duration-(--dur-fast) ease-standard hover:bg-mist active:bg-mist focus-visible:-outline-offset-2',
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={ROW}>{content}</div>
      )}
    </Root>
  )
}
