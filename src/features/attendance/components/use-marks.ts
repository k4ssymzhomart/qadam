'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, useTransition } from 'react'
import { isStandalone } from '@/components/pwa/install-store'
import { trackClientEvent } from '@/features/analytics/actions'
import { ALMATY_OFFSET_MIN } from '@/lib/almaty'
import { usePolling } from '@/lib/polling'
import { createClient } from '@/lib/supabase/client'
import type { AttendanceBoardData, AttendanceRowData, MarkRow } from '../types'
import { callMark, type MarkAnswer, type MarkRequest } from './mark-call'

const OTHERS_EVERY_MS = 10_000
/** So long a list may be on its way before it is asked for again. */
const LIST_LIMIT_MS = 60_000
const HOUR = 3_600_000
const DAY = 24 * HOUR
const LIST = 1000

/** What this phone knows better than the list it was given. */
type Mark = {
  present: boolean
  pending: boolean
  /** «10:02» */
  time: string | null
  settledAt: number
  /** For a person the list does not have yet */
  row?: AttendanceRowData
  /** What a refused mark goes back to */
  before?: Mark
}
type Marks = ReadonlyMap<string, Mark>

/** «10:02» for a mark made just now; the next reading of the list brings the server's own time. */
const clock = () => new Date(Date.now() + ALMATY_OFFSET_MIN * 60_000).toISOString().slice(11, 16)

type Settled = MarkRow & { signup_id: string; user_id: string }
/** The mark is as it was asked for, whoever made it. */
export const isSettled = (answer: MarkAnswer): answer is Settled =>
  'result' in answer && (answer.result === 'marked' || answer.result === 'already_marked') && answer.signup_id !== null

type Known = { id: string; status: string; confirmed_at: string | null }
const fingerprint = (list: readonly Known[]) =>
  list
    .map((s) => `${s.id} ${s.status} ${s.confirmed_at !== null}`)
    .sort()
    .join('\n')

/** When the page stops being right: marking opens, sign-up or the action ends, marking by code, then by hand, is over. */
function nextMoment(data: AttendanceBoardData): number | null {
  const { window, startsAt, endsAt, signupClosesAt } = data
  const end = Date.parse(endsAt)
  if (!data.ended) {
    const opens = window === 'early' ? Date.parse(startsAt) - HOUR : end
    return Math.min(opens, data.signupClosed ? end : Date.parse(signupClosesAt))
  }
  if (window === 'closed') return null
  return end + (window === 'open' ? 6 * HOUR : 14 * DAY)
}

/** The list of the server with the marks of this phone on top. */
function merge(data: AttendanceBoardData, marks: Marks): AttendanceRowData[] {
  const listed = new Set(data.rows.map((row) => row.signupId))
  const added = [...marks].flatMap(([id, { row }]) => (row && !listed.has(id) ? [row] : []))
  return [...added, ...data.rows].map((row) => {
    const mark = marks.get(row.signupId)
    if (mark && !row.confirmed) {
      const time = (row.status === 'attended' ? row.markedAtLabel : null) ?? mark.time
      return { ...row, status: mark.present ? 'attended' : 'registered', markedAtLabel: mark.present ? time : null }
    }
    // Until the list is confirmed, `no_show` only says that a mark was taken back: the row can be marked again.
    return row.status === 'no_show' && data.status === 'published' ? { ...row, status: 'registered' } : row
  })
}

/**
 * The optimistic layer of the attendance board (P3 §5.7): a tick shows at once, then the database answers, and a
 * refusal takes it back. Every number on the board comes from `rows`. While marking is possible, the signups are read
 * again every 10 s, so two people at the door see each other's marks.
 */
export function useMarks(data: AttendanceBoardData, nameOf: (userId: string) => string | undefined) {
  const { initiativeId } = data
  const router = useRouter()
  const t = useTranslations('common')
  const [marks, setMarks] = useState<Marks>(new Map())
  /** `since`: when the list was last asked for. `due`: another window has begun, so it has to be. */
  const [reading, setReading] = useState({ data, since: 0, due: false })
  const [asking, startAsking] = useTransition()
  const inFlight = useRef(new Set<string>())

  // A fresh list replaces the marks that were in the database before it was asked for
  if (reading.data !== data) {
    setReading({ ...reading, data, due: false })
    setMarks(new Map([...marks].filter(([, mark]) => mark.pending || mark.settledAt >= reading.since)))
  }

  function readAgain() {
    const since = performance.now()
    setReading((now) => ({ ...now, since }))
    startAsking(() => router.refresh())
  }

  const marking = data.status === 'published' && (data.window === 'open' || data.window === 'manualOnly')
  const checkOthers = usePolling(
    async () => {
      // A newer question throws the last answer away: on a slow line nothing would ever arrive
      if (asking && performance.now() - reading.since < LIST_LIMIT_MS) return
      const { data: signups, error } = await createClient()
        .from('initiative_signups')
        .select('id, status, confirmed_at')
        .eq('initiative_id', initiativeId)
        .neq('status', 'cancelled')
        .order('registered_at')
        .order('id')
        .limit(LIST)
      if (error) return
      const shown: Known[] = [
        ...data.rows.map((row) => ({ id: row.signupId, status: row.status, confirmed_at: row.confirmed ? '' : null })),
        ...data.queue.map((row) => ({ id: row.signupId, status: 'waitlisted', confirmed_at: null })),
      ]
      // A mark of this phone may lie on top of a list that is right: somebody has changed it since
      const saved = new Map(signups.map((s) => [s.id, s.status]))
      const overruled = [...marks].some(
        ([id, { present, pending }]) => !pending && saved.get(id) !== (present ? 'attended' : 'no_show'),
      )
      // After an answer, so the connection works: a refresh that finds no server reloads the whole page
      if (reading.due || overruled || fingerprint(signups) !== fingerprint(shown)) readAgain()
    },
    marking || reading.due ? OTHERS_EVERY_MS : null,
  )

  // The page notices the next moment by itself. What has begun already is for the server to say, not for this clock.
  const moment = nextMoment(data)
  useEffect(() => {
    if (moment === null) return
    const left = moment - Date.now()
    if (left > DAY) return
    // Begun here and not there: this clock is ahead. The further ahead it seems, the longer until the next question
    const wait = left > 0 ? left + 1000 : Math.min(DAY, Math.max(OTHERS_EVERY_MS, -left / 10))
    const timer = setTimeout(() => setReading((now) => ({ ...now, due: true })), wait)
    return () => clearTimeout(timer)
  }, [moment, data])

  const change = (id: string, next: (mark: Mark | undefined) => Mark | undefined) =>
    setMarks((all) => {
      const copy = new Map(all)
      const mark = next(all.get(id))
      if (mark) copy.set(id, mark)
      else copy.delete(id)
      return copy
    })

  /** The student of an answer, by the name this organiser may see. */
  const personOf = (answer: MarkRow) => ({
    name: nameOf(answer.user_id ?? '') ?? answer.display_name ?? '',
    gradeLabel: answer.grade ? t('gradeLabel', { grade: answer.grade }) : null,
  })

  /** Puts what the database says on the board. */
  function settle(answer: Settled) {
    const present = answer.status === 'attended'
    const now = answer.result === 'marked' ? clock() : null
    change(answer.signup_id, (mark) => ({
      present,
      pending: false,
      time: present ? (now ?? mark?.time ?? null) : null,
      settledAt: performance.now(),
      row: {
        signupId: answer.signup_id,
        userId: answer.user_id,
        ...personOf(answer),
        avatarPreset: answer.avatar_preset,
        status: present ? 'attended' : 'registered',
        markedAtLabel: null,
        hours: data.hoursAwarded,
        hoursChanged: false,
        confirmed: false,
        dispute: null,
      },
    }))
  }

  async function send(request: MarkRequest, method: 'manual' | 'qr' | 'walk_in'): Promise<MarkAnswer> {
    const answer = await callMark(initiativeId, request)
    if (!isSettled(answer)) return answer
    settle(answer)
    if (answer.result === 'marked' && answer.status === 'attended') {
      const actor = data.mode === 'curator' ? 'teacher' : 'coordinator'
      void trackClientEvent('attendance_marked', { method, actor }, isStandalone()).catch(() => {})
    }
    return answer
  }

  /** `null` when the last press on this row is still on its way. */
  async function setPresent(row: AttendanceRowData, present: boolean): Promise<MarkAnswer | null> {
    const id = row.signupId
    if (inFlight.current.has(id)) return null
    inFlight.current.add(id)
    change(id, (before) => ({ ...before, present, pending: true, time: null, settledAt: 0, before }))
    const answer = await send({ userId: row.userId, present }, 'manual')
    inFlight.current.delete(id)
    if (!isSettled(answer)) {
      change(id, (mark) => mark?.before)
      if ('result' in answer) checkOthers() // confirmed or signed off in the meantime
    }
    return answer
  }

  async function addPerson(request: MarkRequest, method: 'qr' | 'walk_in') {
    const answer = await send(request, method)
    if ('result' in answer && answer.result !== 'marked') checkOthers()
    return answer
  }

  return {
    rows: merge(data, marks),
    queue: data.queue.filter((row) => !marks.has(row.signupId)),
    isPending: (signupId: string) => marks.get(signupId)?.pending ?? false,
    personOf,
    setPresent,
    scan: (token: string) => addPerson({ token }, 'qr'),
    /** For somebody who is not on the list; `not_registered` then means that no place is left. */
    walkIn: (userId: string) => addPerson({ userId, walkIn: true }, 'walk_in'),
  }
}

export type MarksOfBoard = ReturnType<typeof useMarks>
