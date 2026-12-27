import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { StatusScreen } from '@/components/ui/status-screen'

/** Taken back, of another school or none at all: the page does not say which (P5-S3). The rail or the tab bar stays. */
export default async function ReviewNotFound() {
  const [t, tErrors] = await Promise.all([getTranslations('teacher.review'), getTranslations('errors')])
  return (
    <div className="flex min-h-[calc(100dvh-var(--tabbar-h))] flex-col md:min-h-dvh">
      <AppHeader variant="pushed" title={t('title')} hideTitle titleInBar back="/teacher/reviews" />
      <StatusScreen
        kind="notFound"
        title={tErrors('workUnavailable')}
        body={t('unavailableBody')}
        action={{ href: '/teacher/reviews', children: t('toQueue') }}
      />
    </div>
  )
}
