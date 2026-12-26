'use client'
import { useTranslations } from 'next-intl'
import { useId, useLayoutEffect, useRef } from 'react'
import { AvatarStack } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Notice } from '@/components/ui/notice'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { leaveTeam, withdrawApplication } from '../actions'
import type { TeamPage } from '../types'
import { TEAMS_LIST, type TeamState } from '../view'
import { ApplicationsSheet } from './applications-sheet'
import { ApplySheet } from './apply-sheet'

type TeamPanelProps = {
  team: Pick<
    TeamPage,
    'id' | 'members' | 'max' | 'roles' | 'acceptsApplications' | 'frozen' | 'application' | 'applications'
  >
  /** null: the school does not confirm the owner any more, so there is nothing to press */
  state: TeamState | null
}

/** Pills of the reader's own standing; the rest of the states speaks through its button */
const PILL = {
  pending: { status: 'pending', label: 'status.pending' },
  declined: { status: 'declined', label: 'status.declined' },
  member: { status: 'accepted', label: 'status.accepted' },
} as const

/**
 * How big the team is and what the reader can do: one ink action at most (docs/02 §7.12). The sheets stand outside the
 * states: when the team changes under an open one, it stays with everything that was typed.
 */
export function TeamPanel({ team, state }: TeamPanelProps) {
  const t = useTranslations('teams')
  const root = useRef<HTMLDivElement>(null)
  const limitId = useId()
  const apply = useSheet<true>()
  const applications = useSheet<true>()
  const leave = useSheet<true>()
  const [pending, act] = useAct()
  const { id, members, frozen, application } = team
  const leads = state === 'lead' || state === 'owner'
  const pill = state && state in PILL ? PILL[state as keyof typeof PILL] : null
  const role = members.find((member) => member.isMe)?.roleTitle

  // Most answers take the pressed button away, before or after a sheet has closed: the keyboard goes on from what
  // stands there then
  const acted = useRef(false)
  const inSheet = Boolean(apply.value || applications.value || leave.value)
  useLayoutEffect(() => {
    if (!acted.current || inSheet || document.activeElement !== document.body) return
    const next = root.current?.querySelector<HTMLElement>('a[href], button') ?? root.current
    next?.focus({ preventScroll: true })
    acted.current = false
  }, [state, inSheet])
  const open = (sheet: { show: (value: true) => void }) => () => {
    acted.current = true
    sheet.show(true)
  }
  const withdraw = () => {
    if (!application) return
    acted.current = true
    void act(() => withdrawApplication({ applicationId: application.id }), { done: t('status.withdrawn') })
  }

  return (
    <div
      ref={root}
      tabIndex={-1}
      className="flex flex-col gap-4 outline-none"
      data-testid="team-panel"
      data-state={state ?? 'locked'}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <AvatarStack
          people={members.map(({ name, avatar }) => ({ name: name ?? t('member'), preset: avatar ?? undefined }))}
        />
        <p className="text-body text-muted">{t('membersOf', { n: members.length, max: team.max })}</p>
        {/* Always there, so that a screen reader says what changes in it */}
        <div role="status" className="flex flex-wrap items-center gap-2">
          {pill && (
            <StatusPill
              kind="application_status"
              status={pill.status}
              size="md"
              label={t(pill.label)}
              data-testid="team-status"
            />
          )}
          {!team.acceptsApplications && <Tag tone="quiet" label={t('full')} data-testid="team-full" />}
        </div>
      </div>

      {frozen && <Notice data-testid="team-frozen">{t('frozen')}</Notice>}
      {(state === 'apply' || state === 'limit') && (
        <div className="flex flex-col gap-2">
          <Button
            block
            aria-disabled={state === 'limit' || undefined}
            aria-describedby={state === 'limit' ? limitId : undefined}
            onClick={state === 'limit' ? undefined : open(apply)}
            data-testid="team-apply"
          >
            {t('apply')}
          </Button>
          {state === 'limit' && (
            <p id={limitId} className="text-small text-muted">
              {t('limit')}
            </p>
          )}
        </div>
      )}
      {state === 'pending' && (
        <Button variant="ghost" block loading={pending} onClick={withdraw} data-testid="team-withdraw">
          {t('withdraw')}
        </Button>
      )}
      {state === 'declined' && (
        <>
          <p className="text-body">{t('declinedNotice')}</p>
          <Button variant="soft" block href={TEAMS_LIST}>
            {t('all')}
          </Button>
        </>
      )}
      {/* After the start nobody new can apply, and what waits can only be declined */}
      {leads && (!frozen || team.applications.length > 0) && (
        <Button block onClick={open(applications)} data-testid="team-applications">
          {t('applications', { n: team.applications.length })}
        </Button>
      )}
      {(state === 'member' || state === 'lead') && !frozen && (
        <Button variant="ghost" block onClick={open(leave)} data-testid="team-leave">
          {t('leave')}
        </Button>
      )}

      {apply.value && <ApplySheet {...apply.sheet} teamId={id} roles={team.roles} />}
      {applications.value && (
        <ApplicationsSheet
          {...applications.sheet}
          applications={team.applications}
          frozen={frozen}
          accepts={team.acceptsApplications}
        />
      )}
      {leave.value && (
        <ConfirmSheet
          {...leave.sheet}
          art="door"
          title={t('leaveConfirmTitle')}
          body={t(role ? 'leaveConfirmBody' : 'newApplicationNeeded')}
          confirmLabel={t('leave')}
          onConfirm={() => act(() => leaveTeam({ teamId: id }), { done: t('left'), onOk: leave.close })}
          data-testid="team-leave-sheet"
        />
      )}
    </div>
  )
}
