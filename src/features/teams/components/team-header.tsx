'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { IconButton } from '@/components/ui/icon-button'
import { Menu } from '@/components/ui/menu'
import { ReportSheet } from '@/features/reports/components/report-sheet'
import { useSheet } from '@/lib/use-sheet'
import { TEAMS_LIST } from '../view'

type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

/** Back to where the person came from; whoever came by a link gets the list of teams (as `useBackToFeed` of actions). */
function useBack() {
  const router = useRouter()
  return () => ((window as WithNavigation).navigation?.canGoBack ? router.back() : router.push(TEAMS_LIST))
}

/** The bar on the violet picture, below 1200 px. */
export function TeamHeader({ actions }: { actions?: ReactNode }) {
  const t = useTranslations('projects')
  const back = useBack()
  return <AppHeader variant="pushed" tone="violet" title={t('team')} hideTitle back={back} actions={actions} />
}

/** From 1200 px the violet card has no bar. */
export function BackButton() {
  const t = useTranslations('ui')
  const back = useBack()
  return <IconButton glyph="back" label={t('back')} variant="onViolet" onClick={back} />
}

/** «···» for those outside the team: nobody reports their own one (P4-S20). */
export function TeamMenu({ teamId, align }: { teamId: string; align: 'start' | 'end' }) {
  const t = useTranslations('projects')
  const tUi = useTranslations('ui')
  const tReport = useTranslations('common.report')
  const report = useSheet<true>()
  return (
    <>
      <Menu
        label={t('team')}
        align={align}
        items={[{ key: 'report', label: tReport('button'), onSelect: () => report.show(true), testId: 'report-open' }]}
        trigger={(props) => (
          <IconButton
            {...props}
            glyph="more"
            label={tUi('more')}
            variant="onViolet"
            // The bar turns white under the last of the picture, and its buttons ink
            className="[&>span]:text-inherit"
            data-testid="team-menu"
          />
        )}
      />
      {report.value && <ReportSheet {...report.sheet} target={{ type: 'team', id: teamId }} />}
    </>
  )
}
