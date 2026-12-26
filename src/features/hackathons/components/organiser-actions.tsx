'use client'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import type { ArtName } from '@/config/art'
import { useAct } from '@/lib/use-act'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { setHackathonStatus } from '../actions'
import type { OrganiserStatus } from '../types'
import { editHackathon } from '../view'
import { useNextFocus } from './use-next-focus'

type SmallTeam = { name: string; size: number }
type OrganiserActionsProps = {
  hackathonId: string
  /** null: P7 finishes a hackathon and gives out the certificates */
  next: OrganiserStatus | null
  /** «18 дек., 10:00», while «Регистрация с» is ahead: until then the school must not hear that it is open */
  opensAt: string | null
  /** Registered teams; for «Начать» */
  teams: number
  /** Those that have fewer people than the minimum */
  small: SmallTeam[]
  minTeamSize: number
  /** Teachers of the school; the admin has no form of theirs */
  editable: boolean
}

/** The next step of the hackathon, one at a time, and «Изменить» (P4-S16). */
export function OrganiserActions({ hackathonId, next, opensAt, editable, ...about }: OrganiserActionsProps) {
  const t = useTranslations('hackathons')
  const tUi = useTranslations('ui')
  const root = useRef<HTMLDivElement>(null)
  const step = useSheet<OrganiserStatus>()
  const acted = useNextFocus(root, next, step.value !== null)
  const LABEL: Record<OrganiserStatus, string> = {
    registration_open: t('openRegistration'),
    in_progress: t('start'),
    judging: t('judge'),
  }
  if (!next && !editable) return null
  return (
    <div ref={root} tabIndex={-1} className="flex flex-col gap-3 outline-none" data-testid="organiser-actions">
      {next && (
        <Button
          block
          onClick={() => {
            acted()
            step.show(next)
          }}
          data-testid="organiser-next-status"
          data-status={next}
        >
          {LABEL[next]}
        </Button>
      )}
      {editable && (
        <Button variant="ghost" block href={editHackathon(hackathonId)} data-testid="organiser-edit">
          {t('organiser.edit')}
        </Button>
      )}
      {step.value === 'registration_open' && opensAt ? (
        <Sheet
          {...step.sheet}
          art="megaphone"
          title={t('registrationFrom', { date: opensAt })}
          description={t('builder.openNowLater')}
          footer={
            <Button block onClick={step.close}>
              {tUi('close')}
            </Button>
          }
          data-testid="status-too-early"
        />
      ) : (
        step.value && (
          <StatusSheet
            {...step.sheet}
            {...about}
            hackathonId={hackathonId}
            status={step.value}
            confirmLabel={LABEL[step.value]}
          />
        )
      )}
    </div>
  )
}

type StatusSheetProps = SheetState &
  Pick<OrganiserActionsProps, 'hackathonId' | 'teams' | 'small' | 'minTeamSize'> & {
    status: OrganiserStatus
    confirmLabel: string
  }

/** The question before a step: there is no way back. «Начать» names the teams that are too small. */
function StatusSheet({ hackathonId, status, confirmLabel, teams, small, minTeamSize, ...sheet }: StatusSheetProps) {
  const t = useTranslations('hackathons.organiser')
  const tUi = useTranslations('ui')
  const [pending, act] = useAct()
  const TEXT: Record<OrganiserStatus, { art: ArtName; title: string; body: string }> = {
    registration_open: { art: 'megaphone', title: t('confirmOpen'), body: t('confirmOpenBody') },
    in_progress: { art: 'rocket', title: t('confirmStart'), body: t('confirmStartBody') },
    judging: { art: 'scales', title: t('confirmJudging'), body: t('confirmJudgingBody') },
  }
  const { art, title, body } = TEXT[status]
  const starts = status === 'in_progress'
  const confirm = () => {
    if (!sheet.open) return // a second tap while the sheet slides out
    void act(() => setHackathonStatus({ hackathonId, status }), { done: t('statusChanged'), onOk: sheet.onClose })
  }
  return (
    <Sheet
      {...sheet}
      dismissible={!pending}
      art={art}
      title={title}
      description={body}
      footer={
        <>
          <Button block loading={pending} onClick={confirm} data-testid="status-confirm">
            {confirmLabel}
          </Button>
          <Button variant="ghost" block disabled={pending} onClick={sheet.onClose}>
            {tUi('cancel')}
          </Button>
        </>
      }
      data-testid="status-sheet"
    >
      {starts && teams === 0 && <p className="text-body">{t('noTeams')}</p>}
      {starts && small.length > 0 && (
        <div className="flex flex-col gap-2" data-testid="status-small-teams">
          <p className="text-body">{t('belowMinList')}</p>
          <ul className="flex flex-col gap-1.5">
            {small.map(({ name, size }, i) => (
              <li key={i} className="flex flex-col text-label">
                <span className="font-semibold wrap-anywhere">{name}</span>
                <span className="text-small text-muted">{t('belowMin', { n: size, min: minTeamSize })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-small text-muted">{t('forwardOnly')}</p>
    </Sheet>
  )
}
