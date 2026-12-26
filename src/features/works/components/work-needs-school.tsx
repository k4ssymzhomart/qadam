'use client'
import { useTranslations } from 'next-intl'
import { AppHeader } from '@/components/shell/app-header'
import { FocusedPage } from '@/components/shell/focused-page'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmSchoolSheet } from '@/features/onboarding'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'

/** /projects/new for a student the school has not confirmed (P4-S1): its sheet is open instead of the builder. */
export function WorkNeedsSchool({ declined }: { declined: boolean }) {
  const t = useTranslations('home')
  const tProjects = useTranslations('projects')
  const { value, show, sheet } = useSheet<true>(true)
  const [pending, run] = useRun()
  return (
    <FocusedPage>
      <AppHeader variant="focused" title={tProjects('new')} close="/projects" />
      <EmptyState
        art="gradcap"
        headingLevel="h1"
        title={t(declined ? 'declinedTitle' : 'title.confirmSchool')}
        body={declined ? t('declinedBody') : tProjects('verifyBody')}
        action={{ children: t('enterCode'), onClick: () => show(true) }}
        className="flex-1 px-page"
        data-testid="work-needs-school"
      />
      {value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />}
    </FocusedPage>
  )
}
