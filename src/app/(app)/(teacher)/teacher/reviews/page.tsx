import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { QueueControls } from '@/features/reviews/components/queue-controls'
import { QueueList } from '@/features/reviews/components/queue-list'
import { getReviewQueue } from '@/features/reviews/queries'
import { parseReviewQueue } from '@/features/reviews/queue-filters'
import { RefreshOnReturn } from '@/features/volunteer/components/refresh-on-return'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('teacher.review'))('title')} · ${brand.name}` }
}

/** /teacher/reviews (P5 §6.2.2, docs/02 §7.18): the works that wait, those a student has asked me about, my decisions. */
export default async function ReviewQueuePage({ searchParams }: PageProps<'/teacher/reviews'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />

  const state = parseReviewQueue(await searchParams)
  const locale = (await getLocale()) as Locale
  const [{ rows, ...rest }, t] = await Promise.all([
    getReviewQueue(viewer, state, locale),
    getTranslations('teacher.review'),
  ])
  return (
    <div className="flex flex-1 flex-col lg:min-h-dvh lg:bg-mist" data-testid="review-queue">
      <AppHeader variant="root" title={t('title')} />
      <QueueControls state={state} found={rows.length} {...rest}>
        <QueueList rows={rows} state={state} />
      </QueueControls>
      <RefreshOnReturn />
    </div>
  )
}
