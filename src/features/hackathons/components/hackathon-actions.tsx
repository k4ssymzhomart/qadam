'use client'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Notice } from '@/components/ui/notice'
import { TeamCallSheet } from '@/features/teams/components/team-call-sheet'
import type { WorkForm } from '@/features/works/types'
import { useAct } from '@/lib/use-act'
import { useSheet } from '@/lib/use-sheet'
import { ensureMaterialsWork, unregisterTeam } from '../actions'
import type { HackathonPage, MyHackathonTeam } from '../types'
import { nearestTeam, sizeRange } from '../view'
import { MaterialsSheet } from './materials-sheet'
import { RegisterTeamSheet } from './register-team-sheet'
import { ResultsSheet } from './results-sheet'
import { TimeLeft, timeKey } from './time-left'
import { useNextFocus } from './use-next-focus'

/** Without its people: the server draws them */
type MyTeam = Omit<MyHackathonTeam, 'members'>
type HackathonActionsProps = {
  hackathon: Pick<
    HackathonPage,
    | 'id'
    | 'title'
    | 'state'
    | 'teamSize'
    | 'ledTeams'
    | 'registrationFrom'
    | 'registrationUntil'
    | 'submitUntil'
    | 'timeLeft'
    | 'results'
  >
  team: MyTeam | null
  /** Every place is taken, although the registration goes on */
  full: boolean
}

/**
 * What a student can do here now: one ink action at most, by `hackathonViewState` (P4 §6). The sheets stand outside the
 * states: when the hackathon moves on under an open one, it stays with everything that was typed.
 */
export function HackathonActions({ hackathon, team, full }: HackathonActionsProps) {
  const t = useTranslations('hackathons')
  const tTeams = useTranslations('teams.sheet')
  const tErrors = useTranslations('errors')
  const tVolunteer = useTranslations('volunteer.detail')
  const { id, title, state, teamSize, ledTeams, registrationFrom, registrationUntil, submitUntil, timeLeft, results } =
    hackathon
  const root = useRef<HTMLDivElement>(null)
  const build = useSheet<true>()
  const registering = useSheet<true>()
  const cancelling = useSheet<true>()
  const materials = useSheet<{ form: WorkForm; team: MyTeam }>()
  const ranks = useSheet<true>()
  const [pending, act] = useAct()

  const inSheet = [build, registering, cancelling, materials, ranks].some(({ value }) => value !== null)
  const acted = useNextFocus(root, state, inSheet)
  const open = (sheet: { show: (value: true) => void }) => () => {
    acted()
    sheet.show(true)
  }

  const upload = () => {
    if (!team) return
    acted()
    void act(() => ensureMaterialsWork({ hackathonId: id, teamId: team.id }), {
      onOk: ({ form }) => materials.show({ form, team }),
    })
  }
  const cancel = () =>
    act(() => unregisterTeam({ hackathonId: id, teamId: team!.id }), {
      done: t('unregistered'),
      onOk: cancelling.close,
    })

  const near = nearestTeam(ledTeams, teamSize)
  const until = registrationUntil && (
    <p className="text-small text-muted">{t('registrationUntil', { date: registrationUntil })}</p>
  )

  const content = () => {
    switch (state) {
      case 'soon':
        return (
          <div className="flex flex-col gap-0.5">
            <p className="text-body">{t('soon')}</p>
            {registrationFrom && (
              <p className="text-small text-muted">{t('registrationFrom', { date: registrationFrom })}</p>
            )}
          </div>
        )
      case 'buildTeam':
        return (
          <>
            <Button block onClick={open(build)} data-testid="hackathon-build-team">
              {t('buildTeam')}
            </Button>
            {until}
          </>
        )
      case 'register':
        return (
          <>
            <Button block onClick={open(registering)} data-testid="hackathon-register">
              {t('register')}
            </Button>
            {until}
          </>
        )
      case 'sizeHint':
        return (
          near && (
            <>
              <Button block href={`/teams/${near.team.id}`} data-testid="hackathon-size-hint">
                {t(near.over ? 'sizeHintOver' : 'sizeHint', { n: near.team.size, range: sizeRange(teamSize) })}
              </Button>
              {until}
            </>
          )
        )
      case 'registrationClosed':
        return (
          <Notice data-testid="hackathon-registration-closed">
            {full ? tErrors('hackathon_full') : t('registrationClosed')}
          </Notice>
        )
      case 'running':
        return <Notice data-testid="hackathon-registration-closed">{t('registrationClosed')}</Notice>
      case 'registered':
        return (
          <>
            <Notice tone="success" data-testid="hackathon-registered">
              {t('registered')}
            </Notice>
            {team?.isLead && (
              <Button variant="ghost" block onClick={open(cancelling)} data-testid="hackathon-unregister">
                {t('unregister')}
              </Button>
            )}
          </>
        )
      case 'upload':
        return (
          <>
            {timeLeft && <TimeLeft key={timeKey(timeLeft)} start={timeLeft} until={submitUntil} />}
            <Button block loading={pending} onClick={upload} data-testid="hackathon-upload">
              {t('upload')}
            </Button>
          </>
        )
      case 'submitted':
      case 'judging': // nothing to do, but the team still wants to know that its materials have arrived
        return (
          team?.submittedAt && (
            <Notice tone="success" data-testid="materials-submitted">
              {t('submittedAt', { time: team.submittedAt })}
            </Notice>
          )
        )
      case 'submissionClosed':
        return (
          <Notice tone="warning" data-testid="hackathon-closed">
            {t('closed')}
          </Notice>
        )
      case 'certificate':
        return (
          <>
            <Button block href="/me/certificates" data-testid="hackathon-certificate">
              {tVolunteer('openCertificate')}
            </Button>
            {results.length > 0 && (
              <Button variant="ghost" block onClick={open(ranks)} data-testid="hackathon-results">
                {t('seeResults')}
              </Button>
            )}
          </>
        )
      case 'results':
        return results.length > 0 ? (
          <Button block onClick={open(ranks)} data-testid="hackathon-results">
            {t('seeResults')}
          </Button>
        ) : (
          <p className="text-body text-muted">{t('noResults')}</p>
        )
      case 'readOnly':
        return null
    }
  }

  return (
    <div ref={root} tabIndex={-1} className="flex flex-col gap-3 outline-none" data-testid="hackathon-actions">
      {content()}
      {build.value && (
        <TeamCallSheet
          {...build.sheet}
          context="hackathon"
          name={tTeams('hackathonName', { title })}
          about={tTeams('hackathonAbout', { title })}
        />
      )}
      {registering.value && (
        <RegisterTeamSheet
          {...registering.sheet}
          hackathonId={id}
          teams={ledTeams}
          teamSize={teamSize}
          offered={state === 'register'}
        />
      )}
      {cancelling.value && (
        <ConfirmSheet
          {...cancelling.sheet}
          art="door"
          title={t('unregisterConfirm')}
          body={t('unregisterBody')}
          confirmLabel={t('unregister')}
          cancelLabel={t('keep')}
          onConfirm={cancel}
          data-testid="unregister-sheet"
        />
      )}
      {materials.value && (
        <MaterialsSheet
          {...materials.sheet}
          hackathonId={id}
          team={team ?? materials.value.team}
          form={materials.value.form}
          taken={state === 'upload'}
          submitUntil={submitUntil}
        />
      )}
      {ranks.value && <ResultsSheet {...ranks.sheet} results={results} />}
    </div>
  )
}
