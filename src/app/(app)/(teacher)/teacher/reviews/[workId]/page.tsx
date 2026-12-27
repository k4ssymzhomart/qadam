import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { FocusedPage } from '@/components/shell/focused-page'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { ReviewScreen } from '@/features/reviews/components/review-screen'
import { getReviewQueue, getReviewWork } from '@/features/reviews/queries'
import { parseReviewQueue } from '@/features/reviews/queue-filters'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded, staffGate } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('teacher.review'))('title')} · ${brand.name}` }
}

/** /teacher/reviews/[workId] (P5 §6.2.3, docs/02 §7.18): one work, and what a teacher decides about it. */
export default async function ReviewPage({ params }: PageProps<'/teacher/reviews/[workId]'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  const gate = staffGate(viewer)
  if (gate) return <NoAccess viewer={viewer} reason={gate} />

  const id = (await params).workId.toLowerCase()
  const locale = (await getLocale()) as Locale
  const [work, waiting] = await Promise.all([
    getReviewWork(viewer, id, locale), // null also for what is no id
    getReviewQueue(viewer, parseReviewQueue({}), locale),
  ])
  if (!work) notFound()
  return (
    <FocusedPage phoneOnly>
      {/* The key is the work alone: an answer renders the same work again, and what is being typed stays */}
      <ReviewScreen
        key={work.id}
        work={work}
        queue={waiting.rows.map(({ id, title, who, when, round }) => ({ id, title, who, when, round }))}
        viewerId={viewer.id}
        canModerate={viewer.isSchoolAdmin}
      />
    </FocusedPage>
  )
}
