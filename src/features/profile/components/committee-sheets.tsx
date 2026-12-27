import 'server-only'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { PortfolioView } from '@/components/committee/portfolio-view'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { TextLink } from '@/components/ui/text-link'
import { track } from '@/features/analytics/track'
import { getOwnPortfolio } from '@/features/committee/own-portfolio'
import { getProfileViews } from '@/features/committee/queries'
import { getWorkFileUrl } from '@/features/works/actions'
import type { Locale } from '@/i18n/locales'
import type { Viewer } from '@/lib/auth/viewer'

/**
 * What a committee would open (P5-S19), read with the student's own session: nothing is written into «Кто смотрел мой
 * профиль». `visible`: whether committees can open it now.
 */
export async function CommitteePreview({
  viewer,
  visible,
  locale,
}: {
  viewer: Viewer
  visible: boolean
  locale: Locale
}) {
  const [t, portfolio, requested] = await Promise.all([
    getTranslations('committee.preview'),
    getOwnPortfolio(viewer, locale),
    headers(),
  ])
  await track(
    'portfolio_viewed',
    { viewer: 'self_preview' },
    {
      userId: viewer.id,
      role: viewer.role,
      schoolId: viewer.schoolId,
      grade: viewer.grade,
      locale,
      userAgent: requested.get('user-agent'),
    },
  )
  return (
    <>
      <Notice
        tone="info"
        title={t('notice')}
        action={
          !visible && (
            <TextLink tone="violet-press" href="/me/settings?section=privacy">
              {t('openSettings')}
            </TextLink>
          )
        }
        className="mb-6"
        data-testid="committee-preview-notice"
      >
        {!visible && t('hiddenNotice')}
      </Notice>
      <PortfolioView mode="preview" portfolio={portfolio} getFileUrl={getWorkFileUrl} />
    </>
  )
}

/** «{вуз} · {дата}», the latest first (US-PRIV-05) */
export async function ProfileViews({ locale }: { locale: Locale }) {
  const [t, views] = await Promise.all([getTranslations('privacy'), getProfileViews(locale)])
  if (views.length === 0) {
    return (
      <EmptyState
        size="section"
        art="search-speech"
        title={t('viewersEmpty')}
        body={t('viewersEmptyBody')}
        data-testid="profile-views-empty"
      />
    )
  }
  return (
    <ul>
      {views.map(({ id, who, date }) => (
        <ListRow key={id} as="li" label={`${who} · ${date}`} data-testid="profile-views-row" />
      ))}
    </ul>
  )
}
