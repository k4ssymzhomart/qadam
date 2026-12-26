'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/shell/app-header'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { useToast } from '@/components/ui/toast'
import { ReportSheet } from '@/features/reports/components/report-sheet'
import { useSheet } from '@/lib/use-sheet'
import { hackathonHref } from '../view'

type WithNavigation = Window & { navigation?: { canGoBack: boolean } }

/** Back to where the person came from; whoever came by a link gets their own list (as `useBackToFeed` of actions). */
function useBack(list: string) {
  const router = useRouter()
  return () => ((window as WithNavigation).navigation?.canGoBack ? router.back() : router.push(list))
}

/** The bar on the violet picture, below 1200 px. */
export function HackathonHeader({ list, actions }: { list: string; actions?: ReactNode }) {
  const t = useTranslations('hackathons')
  const back = useBack(list)
  return <AppHeader variant="pushed" tone="violet" title={t('page')} hideTitle back={back} actions={actions} />
}

/** From 1200 px the violet card has no bar. */
export function BackButton({ list }: { list: string }) {
  const t = useTranslations('ui')
  const back = useBack(list)
  return <IconButton glyph="back" label={t('back')} variant="onViolet" onClick={back} />
}

type HackathonMenuProps = {
  id: string
  title: string
  /** Students; nobody reports what they organise themselves (P4-S20) */
  reportable: boolean
  align: 'start' | 'end'
}

/** «···»: the link, and «Пожаловаться». */
export function HackathonMenu({ id, title, reportable, align }: HackathonMenuProps) {
  const t = useTranslations('hackathons')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const tShare = useTranslations('volunteer.detail')
  const tReport = useTranslations('common.report')
  const toast = useToast()
  const report = useSheet<true>()

  const share = async () => {
    const url = `${window.location.origin}${hackathonHref(id)}`
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title, url })
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return // closed without choosing
      }
    }
    await navigator.clipboard.writeText(url).then(
      () => toast.show({ message: tUi('copied') }),
      () => toast.show({ message: tErrors('generic'), tone: 'error' }),
    )
  }
  const items: MenuItem[] = [
    { key: 'share', label: tShare('shareLink'), onSelect: () => void share(), testId: 'hackathon-share' },
  ]
  if (reportable)
    items.push({ key: 'report', label: tReport('button'), onSelect: () => report.show(true), testId: 'report-open' })
  return (
    <>
      <Menu
        label={t('page')}
        align={align}
        items={items}
        trigger={(props) => (
          <IconButton
            {...props}
            glyph="more"
            label={tUi('more')}
            variant="onViolet"
            // The bar turns white under the last of the picture, and its buttons ink
            className="[&>span]:text-inherit"
            data-testid="hackathon-menu"
          />
        )}
      />
      {report.value && <ReportSheet {...report.sheet} target={{ type: 'hackathon', id }} />}
    </>
  )
}
