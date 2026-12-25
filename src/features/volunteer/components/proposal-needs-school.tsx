'use client'
import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmSchoolSheet } from '@/features/onboarding'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'

/**
 * /volunteer/new for a student the school has not confirmed: the school sheet is open instead of the form. Behind it
 * stays a way to open it again; after the right code the page itself turns into the form.
 */
export function ProposalNeedsSchool({ declined }: { declined: boolean }) {
  const t = useTranslations('home')
  const tForm = useTranslations('volunteer.form')
  const { value, show, sheet } = useSheet<true>(true)
  const [pending, run] = useRun()
  return (
    <FocusedPage>
      <AppHeader variant="focused" title={tForm('newTitle')} close="/volunteer" />
      <EmptyState
        art="gradcap"
        headingLevel="h1"
        title={t(declined ? 'declinedTitle' : 'title.confirmSchool')}
        body={t(declined ? 'declinedBody' : 'verifyBody')}
        action={{ children: t('enterCode'), onClick: () => show(true) }}
        className="flex-1 px-page"
        data-testid="proposal-needs-school"
      />
      {value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />}
    </FocusedPage>
  )
}
