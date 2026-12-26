'use client'
import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { EmptyState } from '@/components/ui/empty-state'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { ConfirmSchoolSheet } from './confirm-school'

type NeedsSchoolPageProps = {
  /** The page that needs a confirmed school */
  title: string
  body: string
  close: string
  declined: boolean
  'data-testid': string
}

/**
 * Something that only a student of the school may do, for one whom the school has not confirmed: its sheet is open instead
 * of the form. Behind it stays a way to open it again; after the right code the page itself turns into the form.
 */
export function NeedsSchoolPage({ title, body, close, declined, 'data-testid': testId }: NeedsSchoolPageProps) {
  const t = useTranslations('home')
  const { value, show, sheet } = useSheet<true>(true)
  const [pending, run] = useRun()
  return (
    <FocusedPage>
      <AppHeader variant="focused" title={title} close={close} />
      <EmptyState
        art="gradcap"
        headingLevel="h1"
        title={t(declined ? 'declinedTitle' : 'title.confirmSchool')}
        body={declined ? t('declinedBody') : body}
        action={{ children: t('enterCode'), onClick: () => show(true) }}
        className="flex-1 px-page"
        data-testid={testId}
      />
      {value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />}
    </FocusedPage>
  )
}
