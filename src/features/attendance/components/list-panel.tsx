'use client'
import { useTranslations } from 'next-intl'
import { useState, type Ref } from 'react'
import { AttendanceRow, type AttendanceRowProps } from '@/components/volunteer/attendance-row'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ListRow } from '@/components/ui/list-row'
import { Notice } from '@/components/ui/notice'
import { SearchField } from '@/components/ui/search-field'
import { useToast } from '@/components/ui/toast'
import { isArtName } from '@/config/art'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import { searchWords } from '@/lib/search-words'
import { useDesktop } from '@/lib/use-desktop'
import type { AttendanceBoardData, AttendanceRowData } from '../types'
import { AttendanceTable } from './attendance-table'

/** «ё» and «е» are one letter to whoever types a name in a hurry. */
const plain = (text: string) => text.toLocaleLowerCase().normalize('NFD').replaceAll('\u0308', '')

type ListPanelProps = {
  rows: readonly AttendanceRowData[]
  isPending: (signupId: string) => boolean
  /** Why nobody can be marked now; the ticks then only show what is there */
  locked?: string
  onToggle?: (row: AttendanceRowData, present: boolean) => void
  /** Curators */
  canChangeHours?: (row: AttendanceRowData) => boolean
  onChangeHours: (row: AttendanceRowData) => void
  onUnmark?: (row: AttendanceRowData) => void
  /** Of the confirmed rows, by the id of the sign-up */
  certificates?: Readonly<Record<string, StaffCertificate>>
  onAdd?: () => void
  onMarkAll?: () => void
  search: Ref<HTMLInputElement>
}

/** «Список»: everybody who signed up, with a tick each (P3-S12). */
export function ListPanel({
  rows,
  isPending,
  locked,
  onToggle,
  canChangeHours,
  onChangeHours,
  onUnmark,
  certificates,
  onAdd,
  onMarkAll,
  search,
}: ListPanelProps) {
  const t = useTranslations('attendance.board')
  const tUi = useTranslations('ui')
  const [query, setQuery] = useState('')
  const words = searchWords(plain(query))
  const found = rows
    .filter(({ name }) => words.every((word) => plain(name).includes(word)))
    .map((row): AttendanceRowProps => ({
      row,
      pending: isPending(row.signupId),
      disabled: !onToggle,
      describedBy: locked && 'attendance-locked',
      onToggle: onToggle && ((present) => onToggle(row, present)),
      onChangeHours: canChangeHours?.(row) ? () => onChangeHours(row) : undefined,
      onUnmark: onUnmark && (() => onUnmark(row)),
      certificate: certificates?.[row.signupId],
    }))
  const inColumns = useDesktop() // one of the two: every chip exists once
  return (
    <div className="flex flex-col gap-3">
      <SearchField
        ref={search}
        value={query}
        onChange={setQuery}
        resultCount={words.length > 0 ? found.length : undefined}
        placeholder={t('search')}
        aria-label={t('search')}
        data-testid="attendance-search"
      />
      {locked && (
        <Notice id="attendance-locked" data-testid="attendance-locked">
          {locked}
        </Notice>
      )}
      {inColumns && found.length > 0 ? (
        <AttendanceTable rows={found} />
      ) : (
        <ul aria-label={t('list')}>
          {found.map((one) => (
            <AttendanceRow key={one.row.signupId} {...one} />
          ))}
        </ul>
      )}
      {found.length === 0 && <p className="py-4 text-body text-muted">{tUi('nothingFound')}</p>}
      {(onAdd || onMarkAll) && (
        <div className="flex flex-col items-stretch gap-2 md:flex-row">
          {onAdd && (
            <Button variant="soft" size="md" onClick={onAdd} data-testid="attendance-walkin">
              {t('addWalkIn')}
            </Button>
          )}
          {onMarkAll && (
            <Button variant="ghost" size="md" onClick={onMarkAll} data-testid="attendance-mark-all">
              {t('markAll')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

type EmptyListProps = {
  initiativeId: string
  /** There is still time to sign up: offer the link */
  share: boolean
  ink: boolean
}

/** Nobody signed up yet (docs/02 §7.33 row 12). */
export function EmptyList({ initiativeId, share, ink }: EmptyListProps) {
  const t = useTranslations('attendance')
  const tUi = useTranslations('ui')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/volunteer/${initiativeId}`)
      toast.show({ message: tUi('copied'), tone: 'success' })
    } catch {
      toast.show({ message: tErrors('generic'), tone: 'error' })
    }
  }
  return (
    <EmptyState
      art="clipboard"
      title={t('empty')}
      body={share ? t('emptyBody') : undefined}
      action={
        share ? { children: t('copyLink'), onClick: () => void copy(), variant: ink ? 'ink' : 'soft' } : undefined
      }
      data-testid="attendance-empty"
    />
  )
}

/** «Очередь»: who waits for a place, in order. Nothing to press: places are given by the rule in the note. */
export function QueuePanel({ queue }: { queue: AttendanceBoardData['queue'] }) {
  const t = useTranslations('attendance.board')
  if (queue.length === 0) return <p className="py-4 text-body text-muted">{t('queueEmpty')}</p>
  return (
    <div className="flex flex-col gap-3" data-testid="attendance-queue">
      <ol aria-label={t('queue')}>
        {queue.map((row) => (
          <ListRow
            key={row.signupId}
            as="li"
            data-id={row.signupId}
            leading={
              <Avatar
                name={row.name}
                preset={isArtName(row.avatarPreset) ? row.avatarPreset : undefined}
                size={40}
                decorative
              />
            }
            label={row.name}
            sublabel={row.gradeLabel}
            value={<span className="tabular-nums">{row.position}</span>}
          />
        ))}
      </ol>
      <p className="text-small text-muted">{t('queueNote')}</p>
    </div>
  )
}
