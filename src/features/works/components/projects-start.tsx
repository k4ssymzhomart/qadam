'use client'
import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PromoCard } from '@/components/ui/promo-card'
import { ConfirmSchoolSheet } from '@/features/onboarding'
import { TeamCallSheet } from '@/features/teams/components/team-call-sheet'
import { cn } from '@/lib/cn'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { ON_MIST } from './projects-controls'

/** Works and teams belong to a school: a student whom it has not confirmed yet is asked for its code first. */
function useConfirmSchool(): [ask: () => void, sheet: ReactNode] {
  const { value, show, sheet } = useSheet<true>()
  const [pending, run] = useRun()
  return [() => show(true), value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />]
}

/** `ConfirmSchoolCard` in the words of this screen */
export function SchoolCard({ declined }: { declined: boolean }) {
  const t = useTranslations('home')
  const tProjects = useTranslations('projects')
  const [ask, sheet] = useConfirmSchool()
  return (
    <>
      <PromoCard
        art="gradcap"
        title={declined ? t('declinedTitle') : t('title.confirmSchool')}
        body={declined ? t('declinedBody') : tProjects('verifyBody')}
        action={{ label: t('enterCode'), onClick: ask, testId: 'confirm-school-open' }}
        data-testid="confirm-school-card"
      />
      {sheet}
    </>
  )
}

/** To the builder, or first to the code of the school */
function useNewWork(limited: boolean): [Pick<ButtonProps, 'onClick' | 'href'>, ReactNode] {
  const [ask, sheet] = useConfirmSchool()
  return [limited ? { onClick: ask } : { href: '/projects/new' }, sheet]
}

/** «Новая работа» beside the title: an ink «+» on phones, with its words from 768 px. `soft`: the list has the ink button. */
export function NewWork({ limited, soft }: { limited: boolean; soft: boolean }) {
  const t = useTranslations('projects')
  const [target, sheet] = useNewWork(limited)
  return (
    <>
      <Button
        {...(target as ButtonProps)}
        variant={soft ? 'soft' : 'ink'}
        size="md"
        icon="plus"
        className={cn('shrink-0 max-md:size-11 max-md:min-h-11 max-md:px-0 max-md:[&>span]:gap-0', soft && ON_MIST)}
        data-testid="projects-new"
      >
        <span className="max-md:sr-only">{t('new')}</span>
      </Button>
      {sheet}
    </>
  )
}

/** «Мои» before the first work (docs/02 §7.33 row 4) */
export function NoWorksYet({ limited }: { limited: boolean }) {
  const t = useTranslations('projects')
  const [target, sheet] = useNewWork(limited)
  return (
    <>
      <EmptyState
        art="lightbulb"
        title={t('empty')}
        body={t('emptyBody')}
        action={{ ...target, children: t('new'), 'data-testid': 'projects-new-empty' } as ButtonProps}
        data-testid="projects-mine-empty"
      />
      {sheet}
    </>
  )
}

type TeamCallProps = {
  limited: boolean
  /** Mine that could look for people */
  works: { id: string; title: string }[]
  /** There is no team to show: the button stands in the empty state (docs/02 §7.33 row 5) */
  empty?: boolean
}

/** «Открыть набор в команду» above the teams (P4-S9): for a new team, or for one of my works. */
export function OpenTeamCall({ limited, works, empty = false }: TeamCallProps) {
  const t = useTranslations('teams')
  const [ask, school] = useConfirmSchool()
  const [open, setOpen] = useState(false)
  const action = {
    children: t('open'),
    onClick: limited ? ask : () => setOpen(true),
    'data-testid': 'teamcall-open',
  }
  return (
    <>
      {empty ? (
        <EmptyState art="blocks" title={t('empty')} body={t('emptyBody')} action={action} data-testid="teams-empty" />
      ) : (
        <Button variant="soft" size="md" icon="plus" className={cn('max-md:w-full', ON_MIST)} {...action} />
      )}
      {limited ? school : <TeamCallSheet open={open} onClose={() => setOpen(false)} context="work" works={works} />}
    </>
  )
}
