'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useId, useLayoutEffect, useRef } from 'react'
import { CertificateMenu } from '@/components/certificates/certificate-menu'
import { Avatar } from '@/components/ui/avatar'
import { Chip } from '@/components/ui/chip'
import { IconButton } from '@/components/ui/icon-button'
import { Menu, type MenuItem } from '@/components/ui/menu'
import { Notice } from '@/components/ui/notice'
import { Spinner } from '@/components/ui/spinner'
import { StatusPill } from '@/components/ui/status-pill'
import { isArtName } from '@/config/art'
import type { AttendanceRowData } from '@/features/attendance/types'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import { cn } from '@/lib/cn'

export type AttendanceRowProps = {
  row: AttendanceRowData
  /** The chip was pressed: `true` = mark as present, `false` = take the mark back */
  onToggle?: (present: boolean) => void
  /** Curators: «Изменить часы». Without it the menu does not offer it */
  onChangeHours?: () => void
  /** «Убрать отметку», offered while the row is marked and not confirmed */
  onUnmark?: () => void
  /** Curators, once the row is confirmed: its menu is about the certificate then (P7-S6) */
  certificate?: StaffCertificate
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
export const hoursText = (hours: number, locale: string) =>
  locale === 'en' ? `${hours}` : `${hours}`.replace('.', ',')

type Shared = Pick<AttendanceRowProps, 'row' | 'disabled'> & {
  /** Of the chip: the keyboard goes on there when the menu has gone */
  markId: string
}

/** The chip that marks somebody, or a pill once that is decided */
export function AttendanceMark({
  row: { name, status, confirmed },
  markId,
  onToggle,
  pending = false,
  disabled = false,
  describedBy,
}: Shared & Pick<AttendanceRowProps, 'onToggle' | 'pending' | 'describedBy'>) {
  const t = useTranslations('attendance.board')
  const tVolunteer = useTranslations('volunteer')
  const present = status === 'attended'
  const locked = disabled || !onToggle
  const label = t(present ? 'marked' : 'mark')
  if (confirmed || status === 'no_show')
    return (
      <StatusPill
        kind="signup_status"
        status={present ? 'attended' : 'no_show'}
        confirmed={present}
        label={present ? tVolunteer('confirmed') : tVolunteer('status.no_show')}
      />
    )
  return (
    <Chip
      id={markId}
      label={label}
      selected={present}
      glyph={present ? 'check' : undefined}
      // «Отметить» alone would be the same button on every row (WCAG 2.5.3: the visible word comes first)
      aria-label={`${label}: ${name}`}
      aria-busy={pending || undefined}
      aria-disabled={locked || undefined}
      aria-describedby={describedBy || undefined}
      onClick={() => {
        if (!pending && !locked) onToggle?.(!present)
      }}
      className={cn(locked && 'opacity-40')}
      data-testid="attendance-toggle"
    />
  )
}

type AttendanceMenuProps = Shared &
  Pick<AttendanceRowProps, 'onChangeHours' | 'onUnmark' | 'certificate'> & { className?: string }

/** «···» of a participant who is marked: the hours, and the way back. Nothing where there is nothing to choose. */
export function AttendanceMenu({
  row: { name, status, confirmed },
  markId,
  onChangeHours,
  onUnmark,
  certificate,
  disabled = false,
  className,
}: AttendanceMenuProps) {
  const t = useTranslations('attendance.board')
  const tUi = useTranslations('ui')
  const present = status === 'attended'

  // «Убрать отметку» takes the menu away with the focus on it: the keyboard goes on from the chip
  const focusWasOnMenu = useRef(false)
  useLayoutEffect(() => {
    if (!focusWasOnMenu.current || present) return
    focusWasOnMenu.current = false
    if (document.activeElement === document.body) document.getElementById(markId)?.focus({ preventScroll: true })
  }, [present, markId])

  const items: MenuItem[] = []
  if (onChangeHours && present) items.push({ key: 'hours', label: t('changeHours'), onSelect: onChangeHours })
  if (onUnmark && present && !confirmed && !disabled)
    items.push({ key: 'unmark', label: t('unmark'), onSelect: onUnmark })
  if (certificate) return <CertificateMenu certificate={certificate} name={name} more={items} className={className} />
  if (items.length === 0) return null
  return (
    <Menu
      label={tUi('actionsFor', { name })}
      items={items}
      className={className}
      onFocus={() => (focusWasOnMenu.current = true)}
      onBlur={() => (focusWasOnMenu.current = false)}
      trigger={(props) => (
        <IconButton {...props} glyph="more" label={tUi('actionsFor', { name })} data-testid="attendance-row-menu" />
      )}
    />
  )
}

/** «Грамота отозвана»: the pill goes on saying that the participation is confirmed */
export function RevokedCertificate({ certificate }: Pick<AttendanceRowProps, 'certificate'>) {
  const t = useTranslations('certificates.staff')
  return certificate?.revoked && <p className="text-small text-danger-ink">{t('revokedToast')}</p>
}

/** What the student wrote about the hours, for curators */
export function AttendanceDispute({ message }: { message: string }) {
  const t = useTranslations('attendance.board')
  return (
    <Notice tone="warning" live="status">
      {t('dispute', { message })}
    </Notice>
  )
}

export function AttendanceAvatar({ row: { name, avatarPreset } }: Pick<AttendanceRowProps, 'row'>) {
  return <Avatar name={name} preset={isArtName(avatarPreset) ? avatarPreset : undefined} size={40} decorative />
}

/**
 * One participant on the attendance list (docs/02 §5.7.17). It only shows and asks: the list keeps the state, marks
 * first and rolls back. Who passes no `onChangeHours` and no `onUnmark` (coordinators) gets no menu.
 */
export function AttendanceRow({
  row,
  onToggle,
  onChangeHours,
  onUnmark,
  certificate,
  pending = false,
  disabled = false,
  helper,
  describedBy,
  as: Root = 'li',
}: AttendanceRowProps) {
  const tVolunteer = useTranslations('volunteer')
  const locale = useLocale()
  const helperId = useId()
  const markId = useId()
  const { name, gradeLabel, status, markedAtLabel, hours, hoursChanged, dispute } = row
  const present = status === 'attended'
  const shared = { row, markId, disabled }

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
        <AttendanceAvatar row={row} />
        {/* the mark goes under a name it does not fit beside: `w-min` is the longest word, which must not break for it */}
        <div className="ml-3.5 flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-2 @max-[14rem]:order-last @max-[14rem]:ml-0 @max-[14rem]:basis-full">
          <div className="flex w-min min-w-28 grow flex-col gap-0.5">
            <p className="text-body wrap-break-word">{name}</p>
            <p className="text-small text-muted empty:hidden">{meta.filter(Boolean).join(' · ')}</p>
            <RevokedCertificate certificate={certificate} />
          </div>
          <div className="flex max-w-full min-w-0 flex-col items-center gap-0.5">
            <AttendanceMark
              {...shared}
              onToggle={onToggle}
              pending={pending}
              describedBy={cn(helper && helperId, describedBy)}
            />
            {pending ? (
              <Spinner size={20} decorative />
            ) : (
              present && markedAtLabel && <p className="text-small text-muted tabular-nums">{markedAtLabel}</p>
            )}
          </div>
        </div>
        <AttendanceMenu
          {...shared}
          onChangeHours={onChangeHours}
          onUnmark={onUnmark}
          certificate={certificate}
          className="-mr-2.5 ml-0.5 shrink-0 @max-[14rem]:ml-auto"
        />
      </div>
      {helper && (
        <p id={helperId} className="text-small text-muted">
          {helper}
        </p>
      )}
      {dispute && <AttendanceDispute message={dispute} />}
    </Root>
  )
}
