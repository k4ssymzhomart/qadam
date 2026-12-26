import { getTranslations } from 'next-intl/server'
import { StatusScreen } from '@/components/ui/status-screen'

/** Not reviewed, for the school only, hidden, or no such work: the page does not say which (P4-S17). */
export default async function WorkUnavailable() {
  const [t, tCommon] = await Promise.all([getTranslations('errors'), getTranslations('common')])
  return (
    <StatusScreen
      kind="notFound"
      title={t('workUnavailable')}
      action={{ href: '/explore', children: tCommon('showcase') }}
    />
  )
}
