'use client'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { IconButton } from '@/components/ui/icon-button'
import { checkUnread, useUnread } from '@/features/notifications/unread'
import { usePolling } from '@/lib/polling'

const EVERY_MS = 30_000

/**
 * Keeps the bells up to date (P3-S22): asks every 30 s while the tab is visible, on focus and on every page. Once per
 * shell, because the header's bell and the rail's are both mounted and only the width hides one.
 */
export function UnreadWatch() {
  const pathname = usePathname()
  const refresh = usePolling(checkUnread, EVERY_MS)

  useEffect(refresh, [pathname, refresh])
  useEffect(() => {
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])
  return null
}

type NotificationBellProps = {
  variant?: 'plain' | 'onViolet'
  /** Fixed for the component gallery, which has no session */
  unread?: boolean
}

/** The bell of root headers and of the rail: a dot while something is unread. */
export function NotificationBell({ variant = 'plain', unread: fixed }: NotificationBellProps) {
  const t = useTranslations('ui')
  const live = useUnread()
  const unread = fixed ?? live
  return (
    <IconButton
      glyph="bell"
      label={unread ? t('notificationsNew') : t('notifications')}
      badge={unread}
      variant={variant}
      href="/notifications"
      data-testid="notification-bell"
    />
  )
}
