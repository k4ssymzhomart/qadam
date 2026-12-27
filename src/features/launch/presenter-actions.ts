'use server'
import { getLocale } from 'next-intl/server'
import { getViewer } from '@/lib/auth/viewer'
import { presenterWords, type PresenterWords } from './components/admin/presenter-words'
import { getPresenter } from './queries'

/**
 * The words of the big screen, read again while it stands: somebody moves the start or the place. `null`: they stay as they
 * are. Nobody is sent to the sign-in page from here, or the hall would look at it.
 */
export async function readPresenterWords(slug: string): Promise<PresenterWords | null> {
  const viewer = await getViewer()
  if (!viewer) return null
  const locale = await getLocale()
  const presenter = await getPresenter(viewer, slug, locale)
  return presenter && presenter !== 'forbidden' ? presenterWords(presenter, locale) : null
}
