'use client'
import { useTranslations } from 'next-intl'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { useToast } from '@/components/ui/toast'
import { ReportSheet } from '@/features/reports/components/report-sheet'
import { useSheet } from '@/lib/use-sheet'
import { buildIcs, type IcsEvent } from '../ics'

type DetailMenuProps = {
  event: Pick<IcsEvent, 'id' | 'title' | 'startsAt' | 'endsAt' | 'location'>
  /** The action is ahead: it can go into a calendar */
  calendar: boolean
  /** Not for an action of my own (P4-S20) */
  reportable: boolean
  onViolet?: boolean
  align?: 'start' | 'end'
}

/** «···» of an action (docs/02 §7.7). */
export function DetailMenu({ event, calendar, reportable, onViolet = false, align = 'end' }: DetailMenuProps) {
  const t = useTranslations('volunteer.detail')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const tReport = useTranslations('common.report')
  const toast = useToast()
  const report = useSheet<true>()
  const link = () => `${window.location.origin}/volunteer/${event.id}`

  const addToCalendar = () => {
    const file = new Blob([buildIcs({ ...event, url: link(), now: new Date() })], {
      type: 'text/calendar;charset=utf-8',
    })
    const url = URL.createObjectURL(file)
    const download = document.createElement('a')
    download.href = url
    download.download = 'event.ics'
    download.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000) // Safari reads the file after the click
  }
  const share = async () => {
    const url = link()
    if (typeof navigator.share === 'function') {
      try {
        return await navigator.share({ title: event.title, url })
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
    { key: 'share', label: t('shareLink'), onSelect: () => void share(), testId: 'initiative-share' },
  ]
  if (calendar)
    items.unshift({
      key: 'calendar',
      label: t('addToCalendar'),
      onSelect: addToCalendar,
      testId: 'initiative-calendar',
    })
  if (reportable)
    items.push({ key: 'report', label: tReport('button'), onSelect: () => report.show(true), testId: 'report-open' })
  return (
    <>
      <Menu
        label={t('title')}
        items={items}
        align={align}
        trigger={(props) => (
          <IconButton
            {...props}
            glyph="more"
            label={tUi('more')}
            variant={onViolet ? 'onViolet' : 'plain'}
            // The bar turns white under the last of the picture, and its buttons ink
            className={onViolet ? '[&>span]:text-inherit' : undefined}
            data-testid="initiative-menu"
          />
        )}
      />
      {report.value && <ReportSheet {...report.sheet} target={{ type: 'initiative', id: event.id }} />}
    </>
  )
}
