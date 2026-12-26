import { getTranslations } from 'next-intl/server'
import { StatusScreen } from '@/components/ui/status-screen'

/** Cancelled, hidden, for the school only, or no such action: the page does not say which (P4-S18). */
export default async function InitiativeUnavailable() {
  const [t, tCommon] = await Promise.all([getTranslations('explore'), getTranslations('common')])
  return (
    <StatusScreen
      kind="notFound"
      title={t('initiativeUnavailableTitle')}
      body={t('initiativeUnavailableBody')}
      action={{ href: '/explore', children: tCommon('showcase') }}
    />
  )
}
