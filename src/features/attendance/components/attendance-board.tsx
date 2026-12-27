'use client'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, useSyncExternalStore } from 'react'
import { ActionBar } from '@/components/shell/action-bar'
import { AppHeader } from '@/components/shell/app-header'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Notice } from '@/components/ui/notice'
import { Ring } from '@/components/ui/ring'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useToast } from '@/components/ui/toast'
import { InitiativePill } from '@/components/volunteer/initiative-pill'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import type { PersonOption } from '@/features/volunteer/types'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import type { AttendanceBoardData, AttendanceRowData, CoordinatorGrant } from '../types'
import { ConfirmListSheet, toConfirm, type Confirmation } from './confirm-list-sheet'
import { HoursSheet } from './hours-sheet'
import { InitiativeMenu } from './initiative-menu'
import { EmptyList, ListPanel, QueuePanel } from './list-panel'
import { ScanPanel } from './scan-panel'
import { useDoor } from './use-door'
import { isSettled, useMarks } from './use-marks'
import { WalkInSheet } from './walk-in-sheet'

type Segment = 'list' | 'queue' | 'scan'

/** From 1200 px the list is the tool; the camera is on the phone (docs/02 §7.20). */
const DESKTOP = '(min-width: 75rem)'
const subscribeDesktop = (changed: () => void) => {
  const query = window.matchMedia(DESKTOP)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
const useDesktop = () =>
  useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  )

type AttendanceBoardProps = {
  data: AttendanceBoardData
  grants: readonly CoordinatorGrant[]
  /** Verified students of the school, by the names this person may see */
  students: readonly PersonOption[]
  /** The end of a new coordinator grant, as text */
  untilLabel?: string | null
  /** For the staff: the certificate of each confirmed row, by the id of the sign-up */
  certificates?: Readonly<Record<string, StaffCertificate>>
}

/**
 * Who came (docs/02 §7.20): the curator's page of an action; for a coordinator at `/scan` the same list and scanner,
 * who marks people and decides nothing else.
 */
export function AttendanceBoard({ data, grants, students, untilLabel = null, certificates }: AttendanceBoardProps) {
  const { initiativeId, title, dateLabel, status, hoursAwarded, window: marking, ended, canAdjust } = data
  const t = useTranslations('attendance')
  const tTeacher = useTranslations('teacher.initiatives')
  const tVolunteer = useTranslations('volunteer')
  const tErrors = useTranslations('errors')
  const toast = useToast()
  const panelId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const notice = useRef<HTMLDivElement>(null)

  const marks = useMarks(data, (userId) => students.find((s) => s.id === userId)?.name)
  /** After something whose button may be gone: «Отметить всех» goes when everybody is marked. */
  const keepFocus = () => {
    const at = document.activeElement
    // the browser takes the focus out of a closed dialog only with the next frame
    if (at === document.body || at?.closest('dialog:not([open])')) panel.current?.focus({ preventScroll: true })
  }
  const door = useDoor(data, marks, keepFocus)
  const { rows, queue } = marks

  const curator = data.mode === 'curator'
  const [published, completed] = [status === 'published', status === 'completed']
  const canMark = published && (marking === 'open' || marking === 'manualOnly')
  const canScan = published && marking === 'open'
  const total = rows.length
  const marked = rows.filter((row) => row.status === 'attended').length
  const unconfirmed = toConfirm(rows).length

  let locked: string | undefined
  if (!published && !completed) locked = tErrors('initiative_not_active')
  else if (published && marking === 'early') locked = tErrors('too_early')
  else if (published && marking === 'closed') locked = tErrors('attendance_window_closed')

  // The segment is in the address: a reload and the back button keep it
  const segments: Segment[] = published ? ['list', 'queue', 'scan'] : queue.length > 0 ? ['list', 'queue'] : ['list']
  if (published && !curator) segments.unshift(segments.pop()!) // coordinators come for the scanner
  const asked = useSearchParams().get('seg')
  const segment = segments.find((s) => s === asked) ?? (curator || !canScan ? 'list' : 'scan')
  const go = (next: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('seg', next)
    window.history.replaceState(null, '', `?${params}`)
  }
  const goAndFocus = (next: Segment) => {
    go(next)
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true }) // the pressed button goes with its segment
      window.scrollTo({ top: 0 })
    })
  }

  const desktop = useDesktop()
  const act = useAct()
  const hoursSheet = useSheet<AttendanceRowData>()
  const confirmSheet = useSheet<true>()
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)

  const toggle = async (row: AttendanceRowData, present: boolean) => {
    toast.dismissErrors()
    const answer = await marks.setPresent(row, present)
    if (answer) door.sayTick(answer)
  }

  const everybody = useSheet<true>()
  /** One after another, so the first real problem stops it with the rest of the list untouched. */
  const markAll = async () => {
    const waiting = rows.filter((row) => row.status === 'registered')
    let done = 0
    for (const row of waiting) {
      const answer = await marks.setPresent(row, true)
      if (answer && 'error' in answer) {
        everybody.close()
        door.sayTick(answer)
        toast.show({ message: t('markAllFailed', { n: waiting.length - done }), tone: 'error' })
        return
      }
      if (!answer || isSettled(answer)) done++
    }
    everybody.close()
    toast.show({ message: t('markAllDone', { n: done }), tone: 'success' })
  }

  const markHere = () => {
    if (!desktop) return goAndFocus('scan')
    go('list')
    requestAnimationFrame(() => search.current?.focus())
  }

  // One ink action, by time: mark people, then confirm the list. The scanner has its own.
  let bar = null
  if (curator && segment !== 'scan' && total > 0 && ended && (published || unconfirmed > 0))
    bar = (
      <Button block onClick={() => confirmSheet.show(true)} data-testid="attendance-confirm">
        {t('confirmList', { n: unconfirmed })}
      </Button>
    )
  else if (curator && segment !== 'scan' && canScan && !ended)
    bar = (
      <Button block onClick={markHere} data-testid="attendance-mark">
        {t('mark')}
      </Button>
    )
  else if (curator && (status === 'draft' || status === 'pending_approval'))
    bar = (
      <Button block href={`/teacher/initiatives/${initiativeId}?mode=edit`} data-testid="attendance-edit">
        {tTeacher('edit')}
      </Button>
    )

  const issued = Math.max(data.certificatesIssued, confirmation?.issued ?? 0)
  const summary = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="text-body text-muted">{dateLabel}</p>
        <InitiativePill {...data} />
      </div>
      {total > 0 && segment !== 'scan' && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Ring value={marked} max={total} label={t('board.marked')} />
          <p className="min-w-0 flex-[1_1_7rem] text-body-strong tabular-nums" data-testid="attendance-counts">
            {t('board.signedUp', { n: total, m: marked })}
          </p>
        </div>
      )}
      {completed && (
        <div ref={notice} tabIndex={-1} className="focus:outline-hidden">
          <Notice
            tone="success"
            title={confirmation ? t('board.confirmed', { n: issued }) : t('issued', { n: issued })}
            data-testid="attendance-confirmed-notice"
          >
            {confirmation && confirmation.capped > 0 && t('capped', { n: confirmation.capped })}
          </Notice>
        </div>
      )}
    </div>
  )

  let content
  if (segment === 'scan')
    content = canScan ? (
      <ScanPanel
        onDecode={door.decode}
        paused={door.placeSheet.sheet.open}
        marked={marked}
        total={total}
        results={door.results}
        timeOf={(userId) => rows.find((row) => row.userId === userId)?.markedAtLabel ?? null}
        adding={door.adding}
        camera={!desktop}
      />
    ) : (
      <Notice data-testid="attendance-locked">{locked ?? tErrors('qr_window_closed')}</Notice>
    )
  else if (segment === 'queue') content = <QueuePanel queue={queue} />
  else if (total === 0 && locked && !(published || completed)) content = <Notice>{locked}</Notice>
  else
    content = (
      <>
        {total === 0 ? (
          <EmptyList initiativeId={initiativeId} share={curator && published && !ended} ink={!bar} />
        ) : (
          <ListPanel
            rows={rows}
            isPending={marks.isPending}
            locked={locked}
            search={search}
            onToggle={canMark ? (row, present) => void toggle(row, present) : undefined}
            // A certificate that is valid is corrected as a whole: «Исправить грамоту» (P7 §0 item 15)
            canChangeHours={(row) =>
              curator && (row.confirmed ? canAdjust && certificates?.[row.signupId]?.revoked !== false : published)
            }
            onChangeHours={hoursSheet.show}
            onUnmark={curator && canMark ? (row) => void toggle(row, false) : undefined}
            certificates={certificates}
          />
        )}
        {canMark && (
          <div className="mt-4 flex flex-col gap-2 md:flex-row">
            <Button variant="soft" size="md" onClick={() => door.addSheet.show(true)} data-testid="attendance-walkin">
              {t('board.addWalkIn')}
            </Button>
            {curator && marked < total && (
              <Button variant="ghost" size="md" onClick={() => everybody.show(true)} data-testid="attendance-mark-all">
                {t('board.markAll')}
              </Button>
            )}
          </div>
        )}
      </>
    )

  const listed = new Set(rows.map((row) => row.userId))
  const place = door.placeSheet.value
  return (
    // While the camera is up the shell takes its navigation away (docs/02 §6.2 rule 4)
    <div data-testid="attendance-board" data-focused-page={(segment === 'scan' && !desktop) || undefined}>
      {curator && (
        <AppHeader
          variant="pushed"
          title={title}
          back="/teacher/initiatives"
          actions={
            segment === 'scan' ? (
              <Button variant="ghost" size="sm" onClick={() => goAndFocus('list')} data-testid="attendance-scan-done">
                {t('board.done')}
              </Button>
            ) : (
              <InitiativeMenu data={data} grants={grants} students={students} untilLabel={untilLabel} />
            )
          }
        />
      )}
      <div className="px-page pb-6 lg:grid lg:max-w-app lg:grid-cols-3 lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:px-page-lg lg:pt-4 max-[359px]:px-page-sm">
        <div className="flex flex-col gap-2 lg:col-start-3 lg:row-start-1">
          {!curator && <h1 className="pt-2 text-title wrap-break-word">{title}</h1>}
          {summary}
        </div>
        <div className="pt-6 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:pt-0">
          {segments.length > 1 && (
            <SegmentedControl
              semantics="tabs"
              panelId={panelId}
              aria-label={t('mark')}
              value={segment}
              onChange={go}
              options={segments.map((value) => ({
                value,
                label: t(`board.${value === 'scan' ? 'scanner' : value}`),
                count: value === 'queue' && queue.length > 0 ? queue.length : undefined,
                testId: `attendance-segment-${value}`,
              }))}
              className="mb-4"
            />
          )}
          <div
            ref={panel}
            id={panelId}
            tabIndex={-1}
            {...(segments.length > 1 && { role: 'tabpanel', 'aria-labelledby': `${panelId}-tab-${segment}` })}
            className="focus:outline-hidden"
          >
            {content}
          </div>
        </div>
        {bar && (
          // On a phone the bar reaches down behind the tab bar; from 1200 px it stands beside the list
          <div className="contents lg:col-start-3 lg:row-start-2 lg:block">
            <ActionBar
              primary={bar}
              className="-mx-page -mb-(--tabbar-h) pb-[calc(1rem+var(--tabbar-h))] md:mx-0 md:mb-0 max-[359px]:-mx-page-sm"
            />
          </div>
        )}
      </div>

      {door.addSheet.value && (
        <WalkInSheet
          {...door.addSheet.sheet}
          students={students.filter((s) => !listed.has(s.id))}
          pending={door.adding}
          onAdd={(s) => void door.add({ userId: s.id, name: s.name })}
        />
      )}
      {place && (
        <ConfirmSheet
          {...door.placeSheet.sheet}
          onAfterClose={() => {
            door.placeSheet.sheet.onAfterClose()
            keepFocus()
          }}
          art="nametag"
          title={tVolunteer('full')}
          body={t('addCapacityBody')}
          confirmLabel={t('addCapacity')}
          onConfirm={() => door.addPlace(place)}
          data-testid="attendance-add-capacity"
        />
      )}
      {hoursSheet.value && <HoursSheet {...hoursSheet.sheet} row={hoursSheet.value} act={act} />}
      {everybody.value && (
        <ConfirmSheet
          {...everybody.sheet}
          onAfterClose={() => {
            everybody.sheet.onAfterClose()
            keepFocus()
          }}
          art="clipboard"
          title={t('markAllConfirm')}
          body={
            <>
              {t('markAllBody')}
              <span className="mt-2 block text-body-strong text-ink tabular-nums">
                {t('counter', { n: marked, total })}
              </span>
            </>
          }
          confirmLabel={t('board.markAll')}
          onConfirm={markAll}
          data-testid="attendance-mark-all-sheet"
        />
      )}
      {confirmSheet.value && (
        <ConfirmListSheet
          {...confirmSheet.sheet}
          onAfterClose={() => {
            confirmSheet.sheet.onAfterClose()
            notice.current?.focus() // what opened the sheet has gone with the open list
          }}
          initiativeId={initiativeId}
          rows={rows}
          hoursAwarded={hoursAwarded}
          act={act}
          onConfirmed={setConfirmation}
        />
      )}
    </div>
  )
}
