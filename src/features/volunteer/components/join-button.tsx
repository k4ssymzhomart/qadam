'use client'
import { useTranslations } from 'next-intl'
import { startTransition, useEffect, useLayoutEffect, useOptimistic, useRef, useState } from 'react'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { useToast } from '@/components/ui/toast'
import { isFull, JOIN_STATUS, JoinAction, type JoinTarget } from '@/components/volunteer/join-action'
import { ConfirmSchoolSheet } from '@/features/onboarding'
import { useAct } from '@/lib/use-act'
import { useRun } from '@/lib/use-run'
import { useSheet } from '@/lib/use-sheet'
import { joinInitiative, leaveInitiative } from '../actions'
import type { EventCardViewer, JoinEntry, JoinResult, SignupStatus } from '../types'
import { celebrateFirstJoin, FirstJoinCelebration } from './first-join'

/** The spinner turns this long at most, then the answer is guessed (docs/02 §5.7.1: 300 ms). */
const GUESS_AFTER = 250

type JoinButtonProps = {
  /** An `EventCardInitiative` */
  initiative: JoinTarget
  viewer: EventCardViewer
  waitlistPosition?: number | null
  /** Where the tap came from, for `initiative_joined` */
  entry: JoinEntry
  /** `sm`: `action` of an `EventCard` · `lg`: the ink button of the detail page */
  size?: 'sm' | 'lg'
  /** The student already has this action at the same time: it asks before joining */
  overlapTitle?: string | null
}
type Shown = { viewer: EventCardViewer; position: number | null }

const viewerOf = (status: SignupStatus): EventCardViewer =>
  status === 'registered' || status === 'waitlisted' ? status : status === 'attended' ? 'pending' : 'none'

/** On a card the answer may be there before the second tap of a double tap, which then finds the card's link there. */
function ignoreSecondTap(button: HTMLElement | null) {
  const card = button?.closest('article')
  const ignore = (event: Event) => event.preventDefault()
  card?.addEventListener('click', ignore, true)
  window.setTimeout(() => card?.removeEventListener('click', ignore, true), 500)
}

/**
 * One tap and the student is in (F2.2): the pill shows before the server has answered and goes back when it says no.
 * The result is said in a toast with an undo; the first registration on a device gets a moment before that.
 */
export function JoinButton({
  initiative,
  viewer,
  waitlistPosition = null,
  entry,
  size = 'sm',
  overlapTitle,
}: JoinButtonProps) {
  const t = useTranslations('volunteer')
  const toast = useToast()
  const [pending, act] = useAct()
  const [schoolPending, runSchool] = useRun()
  const school = useSheet<true>()
  const overlap = useSheet<string>()
  const agreed = useRef(false)

  // The server's answer holds until the page brings a state of its own
  const [answer, setAnswer] = useState<Shown | null>(null)
  const fromPage = `${viewer}:${waitlistPosition ?? ''}`
  const [seen, setSeen] = useState(fromPage)
  if (seen !== fromPage) {
    setSeen(fromPage)
    setAnswer(null)
  }
  const [shown, guess] = useOptimistic<Shown>(answer ?? { viewer, position: waitlistPosition })

  // The pressed button (or the undo in the toast) has gone: the keyboard goes on from what stands in its place.
  // Before the effect of `useRun`, which would take the heading of the section.
  const root = useRef<HTMLSpanElement>(null)
  const acted = useRef(false)
  useLayoutEffect(() => {
    if (!acted.current || document.activeElement !== document.body) return
    root.current?.querySelector<HTMLElement>(`button, [${JOIN_STATUS}]`)?.focus({ preventScroll: true })
  }, [shown.viewer, pending])

  // «Ты в списке» does not outlive a registration that was cancelled elsewhere on the page
  const said = useRef(0)
  const dismiss = toast.dismiss
  useEffect(() => {
    if (viewer === 'none') dismiss(said.current)
  }, [viewer, dismiss])

  const leave = (was: SignupStatus) => {
    acted.current = true
    void act(
      () => {
        guess({ viewer: 'none', position: null })
        return leaveInitiative({ initiativeId: initiative.id })
      },
      {
        done: t(was === 'waitlisted' ? 'leftWaitlistToast' : 'leftToast'),
        onOk: () => setAnswer({ viewer: 'none', position: null }),
      },
    )
  }

  const full = isFull(initiative)
  const settle = ({ status, position }: JoinResult) => {
    setAnswer({ viewer: viewerOf(status), position })
    const say = (message: string, tone?: 'success') =>
      (said.current = toast.show({
        message,
        tone,
        action: { label: t('undo'), onClick: () => leave(status) },
        duration: 6000,
      }))
    if (status === 'waitlisted') {
      if (!full) return void say(t('raceWaitlisted'))
      return void say(position === null ? t('status.waitlisted') : t('waitlistedToast', { n: position }))
    }
    if (status !== 'registered') return
    const joined = () => void say(t('joinedToast'), 'success')
    if (!celebrateFirstJoin(joined)) joined()
  }

  const join = () => {
    acted.current = true
    ignoreSecondTap(root.current)
    void act(
      async () => {
        const timer = window.setTimeout(
          () => startTransition(() => guess({ viewer: full ? 'waitlisted' : 'registered', position: null })),
          GUESS_AFTER,
        )
        try {
          return await joinInitiative({ initiativeId: initiative.id, entry })
        } finally {
          window.clearTimeout(timer)
        }
      },
      {
        onOk: settle,
        onError: (error) => {
          // The page may be older than the membership (docs/01 §7.2)
          if (error.key !== 'errors.only_verified_students') return false
          school.show(true)
          return true
        },
      },
    )
  }

  return (
    <span ref={root} className="contents">
      <JoinAction
        initiative={initiative}
        viewer={shown.viewer}
        waitlistPosition={shown.position}
        onJoin={() => (overlapTitle ? overlap.show(overlapTitle) : join())}
        onConfirmSchool={() => school.show(true)}
        pending={pending}
        size={size}
      />
      {overlap.value && (
        <ConfirmSheet
          {...overlap.sheet}
          onAfterClose={() => {
            overlap.sheet.onAfterClose()
            if (agreed.current) join() // the focus is back on the button by now
            agreed.current = false
          }}
          art="alarm"
          title={t('overlapTitle')}
          body={t('overlap', { title: overlap.value })}
          confirmLabel={t('joinAnyway')}
          onConfirm={() => {
            agreed.current = true
            overlap.close()
          }}
          data-testid="volunteer-overlap-sheet"
        />
      )}
      {school.value && <ConfirmSchoolSheet {...school.sheet} pending={schoolPending} run={runSchool} />}
      <FirstJoinCelebration />
    </span>
  )
}
