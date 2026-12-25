import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { brand } from '@/config/brand'
import { getNotifications } from '@/features/notifications/queries'
import type { Locale } from '@/i18n/locales'
import { roleHome } from '@/lib/auth/routes'
import { requireOnboarded } from '@/lib/auth/viewer'
import { NotificationList } from './notification-list'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('notifications'))('page.title')} · ${brand.name}` }
}

/** /notifications (docs/02 §7.30), the same for every role. */
export default async function NotificationsPage() {
  const viewer = await requireOnboarded()
  const locale = (await getLocale()) as Locale
  const [t, all, unread] = await Promise.all([
    getTranslations('notifications'),
    getNotifications(viewer, locale),
    getNotifications(viewer, locale, { unreadOnly: true }),
  ])
  return (
    <div className="mx-auto max-w-reading pb-10" data-testid="notifications">
      <AppHeader variant="pushed" title={t('page.title')} homeHref={roleHome(viewer)} />
      {/* rows bring the page's padding; this makes it the title's 48 px */}
      <div className="lg:px-page">
        <NotificationList all={all} unread={unread} />
      </div>
    </div>
  )
}
