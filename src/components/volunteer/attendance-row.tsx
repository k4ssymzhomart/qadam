'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useId, useLayoutEffect, useRef } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Chip } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { Notice } from '@/components/ui/notice'
import { Spinner } from '@/components/ui/spinner'
import { StatusPill } from '@/components/ui/status-pill'
import { isArtName } from '@/config/art'
import type { AttendanceRowData } from '@/features/attendance/types'
import { cn } from '@/lib/cn'

type AttendanceRowProps = {
  row: AttendanceRowData
  /** The chip was pressed: `true` = mark as present, `false` = take the mark back */
  onToggle?: (present: boolean) => void
  /** Curators: «Изменить часы». Without it the menu does not offer it */
  onChangeHours?: () => void
  /** «Убрать отметку», offered while the row is marked and not confirmed */
  onUnmark?: () => void
  /** The mark is on its way: the chip already shows it, further presses wait */
  pending?: boolean
  /** Marking is not possible now; say why in `helper` or in a text on the page (`describedBy`) */
  disabled?: boolean
  helper?: string
  /** Id of a text outside the rows that explains `disabled` for all of them */
  describedBy?: string
  as?: 'li' | 'div'
}

/** «2.5» from the database, «2,5» on the screen */
const hoursText = (hours: number, locale: string) => (locale === 'en' ? `${hours}` : `${hours}`.replace('.', ','))

/**
 * One participant on the attendance list (docs/02 §5.7.17). It only shows and asks: the list keeps the state, marks
 * first and rolls back. Who passes no `onChangeHours` and no `onUnmark` (coordinators) gets no menu.
 */
export function AttendanceRow({
  row,
  onToggle,
  onChangeHours,
  onUnmark,
  pending = false,
  disabled = false,
  helper,
  describedBy,
  as: Root = 'li',
}: AttendanceRowProps) {
  const t = useTranslations('attendance.board')
  const tVolunteer = useTranslations('volunteer')
  const tUi = useTranslations('ui')
  const locale = useLocale()
  const helperId = useId()
  const chipId = useId()
  const { name, gradeLabel, avatarPreset, status, markedAtLabel, hours, hoursChanged, confirmed, dispute } = row
  const present = status === 'attended'
  const locked = disabled || !onToggle
  const label = t(present ? 'marked' : 'mark')

  // «Убрать отметку» takes the menu away with the focus on it: the keyboard goes on from the chip
  const focusWasOnMenu = useRef(false)
  useLayoutEffect(() => {
    if (!focusWasOnMenu.current || present) return
    focusWasOnMenu.current = false
    if (document.activeElement === document.body) document.getElementById(chipId)?.focus({ preventScroll: true })
  }, [present, chipId])

  const items: MenuItem[] = []
  if (onChangeHours && present) items.push({ key: 'hours', label: t('changeHours'), onSelect: onChangeHours })
  if (onUnmark && present && !confirmed && !disabled)
    items.push({ key: 'unmark', label: t('unmark'), onSelect: onUnmark })

  const meta = [gradeLabel, hoursChanged && present && tVolunteer('hours', { n: hoursText(hours, locale) })]
  return (
    <Root
      data-testid="attendance-row"
      data-id={row.signupId}
      data-status={status}
      className="@container flex min-h-16 flex-col justify-center gap-2 border-b border-line py-2.5 last:border-b-0"
    >
      {/* 14rem: with text at 200 % the words take the whole width, under the picture and the menu */}
      <div className="flex items-center @max-[14rem]:flex-wrap @max-[14rem]:gap-y-1">
        <Avatar name={name} preset={isArtName(avatarPreset) ? avatarPreset : undefined} size={40} decorative />
        {/* the mark goes under a name it does not fit beside: `w-min` is the longest word, which must not break for it */}
        <div className="ml-3.5 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-2 @max-[14rem]:order-last @max-[14rem]:ml-0 @max-[14rem]:basis-full">
          <div className="flex w-min min-w-28 grow flex-col gap-0.5">
            <p className="text-body wrap-break-word">{name}</p>
            <p className="text-small text-muted empty:hidden">{meta.filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex max-w-full min-w-0 flex-col items-center gap-0.5">
            {confirmed || status === 'no_show' ? (
              <StatusPill
                kind="signup_status"
                status={present ? 'attended' : 'no_show'}
                confirmed={present}
                label={present ? tVolunteer('confirmed') : tVolunteer('status.no_show')}
              />
            ) : (
              <Chip
                id={chipId}
                label={label}
                selected={present}
                glyph={present ? 'check' : undefined}
                // «Отметить» alone would be the same button on every row (WCAG 2.5.3: the visible word comes first)
                aria-label={`${label}: ${name}`}
                aria-busy={pending || undefined}
                aria-disabled={locked || undefined}
                aria-describedby={cn(helper && helperId, describedBy) || undefined}
                onClick={() => {
                  if (!pending && !locked) onToggle?.(!present)
                }}
                className={cn(locked && 'opacity-40')}
                data-testid="attendance-toggle"
              />
            )}
            {pending ? (
              <Spinner size={20} decorative />
            ) : (
              present && markedAtLabel && <p className="text-small text-muted tabular-nums">{markedAtLabel}</p>
            )}
          </div>
        </div>
        {items.length > 0 && (
          <Menu
            label={tUi('actionsFor', { name })}
            items={items}
            className="-mr-2.5 ml-0.5 shrink-0 @max-[14rem]:ml-auto"
            onFocus={() => (focusWasOnMenu.current = true)}
            onBlur={() => (focusWasOnMenu.current = false)}
            trigger={(props) => (
              <IconButton
                {...props}
                glyph="more"
                label={tUi('actionsFor', { name })}
                data-testid="attendance-row-menu"
              />
            )}
          />
        )}
      </div>
      {helper && (
        <p id={helperId} className="text-small text-muted">
          {helper}
        </p>
      )}
      {dispute && (
        <Notice tone="warning" live="status">
          {t('dispute', { message: dispute })}
        </Notice>
      )}
    </Root>
  )
}
