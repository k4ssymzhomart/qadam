'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { parseScanPayload } from '@/components/qr/parse-scan-payload'
import { useToast } from '@/components/ui/toast'
import { useMessage } from '@/i18n/use-message'
import { createClient } from '@/lib/supabase/client'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { raiseCapacity } from '../actions'
import { attendanceFeedback } from '../feedback'
import type { AttendanceBoardData, AttendanceFeedback } from '../types'
import type { MarkAnswer } from './mark-call'
import type { ScanResult } from './scan-panel'
import { isSettled, type MarksOfBoard } from './use-marks'

const LAST_RESULTS = 5
const FULL: AttendanceFeedback = { tone: 'warning', key: 'attendance.full' }
const FAILED: AttendanceFeedback = { tone: 'error', key: 'errors.generic' }

/** The queue at the door does not wait long for this. */
const PLACES_WITHIN_MS = 3000

type Person = { userId: string; name: string }

/** Whether a place is free now: the curator may have added one since this page was opened. No answer is no place. */
async function hasFreePlace(initiativeId: string): Promise<boolean> {
  const { data } = await createClient()
    .from('initiatives')
    .select('capacity, registered_count')
    .eq('id', initiativeId)
    .abortSignal(AbortSignal.timeout(PLACES_WITHIN_MS))
    .maybeSingle()
  return data !== null && (data.capacity === null || data.registered_count < data.capacity)
}

/**
 * What an organiser sees and answers while people come in: the results of scans, and students who are not on the list
 * (P3-S13, P3-S14). Every answer is a toast; those of the scanner also stay in its last five results.
 */
export function useDoor(data: AttendanceBoardData, marks: MarksOfBoard, keepFocus: () => void) {
  const { initiativeId, capacity } = data
  const curator = data.mode === 'curator'
  const t = useTranslations('attendance')
  const message = useMessage()
  const toast = useToast()
  const [, run] = useRun()

  const wordsOf = ({ key, values = {} }: AttendanceFeedback) =>
    message(key, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, `${value}`])))

  const lastToast = useRef(0)
  function say(feedback: AttendanceFeedback, onAdd?: () => void) {
    toast.dismiss(lastToast.current) // in a queue only the last answer matters
    const { tone } = feedback
    lastToast.current = toast.show({
      message: wordsOf(feedback),
      tone: tone === 'success' || tone === 'error' ? tone : 'neutral',
      action: onAdd && { label: t('add'), onClick: onAdd },
    })
  }

  const feedbackOf = (answer: MarkAnswer) =>
    'error' in answer
      ? attendanceFeedback(answer)
      : attendanceFeedback(answer, {
          name: marks.personOf(answer).name || undefined,
          time: marks.rows.find((row) => row.userId === answer.user_id)?.markedAtLabel ?? undefined,
        })

  const [results, setResults] = useState<readonly ScanResult[]>([])
  const nextId = useRef(0)
  function remember(result: Omit<ScanResult, 'id'>) {
    const id = nextId.current++
    setResults((last) => {
      const [newest] = last
      // a code that stays in front of the camera is read every 4 s: its answer is there already
      if (newest && (['label', 'detail', 'userId'] as const).every((key) => newest[key] === result[key])) return last
      return [
        { id, ...result },
        // the question about this student has its answer
        ...last
          .map((r) => (r.userId && r.userId === result.userId ? { ...r, onAdd: undefined } : r))
          .slice(0, LAST_RESULTS - 1),
      ]
    })
  }
  /** «Аружан С. — на месте» with the grade, or the name with what happened. */
  function rememberPerson(answer: MarkAnswer, feedback: AttendanceFeedback, onAdd?: () => void) {
    const words = wordsOf(feedback)
    const person = 'result' in answer && answer.user_id ? marks.personOf(answer) : null
    const named = !person || Boolean(feedback.values?.name)
    remember({
      tone: feedback.tone,
      label: named ? words : person.name,
      detail: named ? (person?.gradeLabel ?? null) : words,
      userId: 'result' in answer ? answer.user_id : null,
      onAdd,
    })
  }

  // Students who are not on the list --------------------------------------------------------------------------------
  const addSheet = useSheet<true>()
  const placeSheet = useSheet<Person>()
  const [adding, setAdding] = useState(false)
  const busy = useRef(false)

  async function tryToAdd({ userId }: Person): Promise<'done' | 'full' | 'failed'> {
    const answer = await marks.walkIn(userId)
    if ('result' in answer && answer.result === 'not_registered') return 'full'
    const feedback = feedbackOf(answer)
    const done = 'result' in answer && answer.result !== 'invalid_token'
    if (done) {
      addSheet.close()
      placeSheet.close()
      rememberPerson(answer, feedback)
    }
    say(feedback)
    return done ? 'done' : 'failed'
  }

  /** One at a time: a second press while the first is on its way does nothing. */
  async function once(work: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setAdding(true)
    try {
      await work()
    } finally {
      busy.current = false
      setAdding(false)
      requestAnimationFrame(keepFocus) // «Добавить» goes with its question
    }
  }

  const add = (person: Person) =>
    once(async () => {
      if ((await tryToAdd(person)) !== 'full') return
      if (curator) placeSheet.show(person)
      else say(FULL)
    })

  /** «Добавить место и отметить». The mark goes first: a place may have come free, or the last try only lost the mark. */
  const addPlace = (person: Person) =>
    once(() =>
      run(async () => {
        if ((await tryToAdd(person)) !== 'full') return
        const raised = await raiseCapacity({ initiativeId })
        if (!raised.ok) return say({ tone: 'error', key: raised.error.key })
        if ((await tryToAdd(person)) === 'full') say(FAILED)
      }),
    )

  // Codes -----------------------------------------------------------------------------------------------------------
  /** `true` when a person was marked. Any other QR is refused here, without a call. */
  async function decode(text: string): Promise<boolean> {
    const code = parseScanPayload(text)
    if (code?.type !== 'participant') {
      const wrong = attendanceFeedback({ local: 'wrong_code' })
      say(wrong)
      remember({ tone: wrong.tone, label: wordsOf(wrong), detail: null, userId: null })
      return false
    }
    const answer = await marks.scan(code.token)
    if ('result' in answer && answer.result === 'not_registered' && answer.user_id) {
      const seemsFull = !curator && capacity !== null && marks.rows.length >= capacity
      const full = seemsFull && !(await hasFreePlace(initiativeId))
      const person = { userId: answer.user_id, name: marks.personOf(answer).name }
      const onAdd = full ? undefined : () => void add(person)
      const feedback = full ? FULL : attendanceFeedback(answer)
      say(feedback, onAdd)
      rememberPerson(answer, feedback, onAdd)
      return false
    }
    const feedback = feedbackOf(answer)
    say(feedback)
    rememberPerson(answer, feedback)
    return 'result' in answer && answer.result === 'marked'
  }

  /** What a tick answers when it could not do what was asked. A tick that worked is on the row already. */
  function sayTick(answer: MarkAnswer) {
    if (isSettled(answer)) return
    // «Нет в списке. Добавить?» would be the wrong question: the row was there a moment ago
    say('result' in answer && answer.result === 'not_registered' ? FAILED : feedbackOf(answer))
  }

  return { decode, results, add, addPlace, adding, addSheet, placeSheet, sayTick }
}
