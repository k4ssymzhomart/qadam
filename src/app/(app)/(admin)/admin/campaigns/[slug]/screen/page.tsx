import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { FocusedPage } from '@/components/shell/focused-page'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { Poster } from '@/features/launch/components/admin/poster'
import { PresenterScreen } from '@/features/launch/components/admin/presenter-screen'
import { presenterWords } from '@/features/launch/components/admin/presenter-words'
import { getPresenter } from '@/features/launch/queries'
import { presenterTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'
import { requireOnboarded } from '@/lib/auth/viewer'

type Props = PageProps<'/admin/campaigns/[slug]/screen'>

/** The same words for every campaign: a title in the tab would stay in the browser's history. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('launch.admin'))('listTitle')} · ${brand.name}` }
}

/**
 * /admin/campaigns/[slug]/screen (docs/02 §7.29, docs/04 §4.1) [L1]: the projector of the hall, numbers only; `?print=1` is
 * the poster for the wall.
 */
export default async function PresenterPage({ params, searchParams }: Props) {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin && !viewer.isSchoolAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const [{ slug }, { print }, locale] = await Promise.all([params, searchParams, getLocale() as Promise<Locale>])
  const presenter = await getPresenter(viewer, slug, locale)
  if (!presenter) notFound()
  if (presenter === 'forbidden') return <NoAccess viewer={viewer} reason="wrongRole" />

  const words = await presenterWords(presenter, locale)
  return (
    <FocusedPage>
      <MoreTexts names={presenterTexts}>
        {print === '1' ? (
          <Poster presenter={presenter} words={words} />
        ) : (
          <PresenterScreen presenter={presenter} words={words} />
        )}
      </MoreTexts>
    </FocusedPage>
  )
}
