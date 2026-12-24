import { getLocale, getTranslations } from 'next-intl/server'
import { FocusedShell } from '@/components/shell/focused-shell'
import { EmptyState } from '@/components/ui/empty-state'
import type { Locale } from '@/i18n/locales'
import { formatDate } from '@/lib/dates'
import { DeletionPendingActions } from './deletion-pending-actions'

const GRACE_DAYS = 7

/** Replaces every signed-in page while a deletion waits (US-PRIV-06, N9). */
export async function DeletionPendingScreen({ requestedAt }: { requestedAt: string }) {
  const [t, locale] = await Promise.all([getTranslations('settings'), getLocale()])
  const date = new Date(new Date(requestedAt).getTime() + GRACE_DAYS * 86_400_000)
  return (
    <FocusedShell header={null} inlineAction>
      <div
        data-testid="deletion-pending"
        className="mx-auto flex min-h-dvh w-full max-w-column flex-col px-page md:px-0"
      >
        <EmptyState
          art="trash"
          headingLevel="h1"
          title={t('deletePendingTitle', { date: formatDate(date, locale as Locale) })}
          body={t('deletePendingBody')}
          className="flex-1"
        />
        <DeletionPendingActions />
      </div>
    </FocusedShell>
  )
}
