'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { OptionRow } from '@/components/ui/option-row'
import { Sheet } from '@/components/ui/sheet'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { registerTeam } from '../actions'
import type { HackathonPage, LedTeam } from '../types'
import { sizeRange } from '../view'
import { TeamPeople } from './team-people'
import { useNextFocus } from './use-next-focus'

type RegisterTeamSheetProps = SheetState & {
  hackathonId: string
  /** The teams I lead, as the page knows them now */
  teams: LedTeam[]
  teamSize: HackathonPage['teamSize']
  /** False once there is nothing to register any more: the last place is taken, or the registration is over */
  offered: boolean
}

/**
 * «Зарегистрировать команду» (P4-S14): which team, when several of mine fit, and who is in it. Rendered while it is open.
 * The page may change under it: after a refusal it is read again, so the sizes here are always those of now.
 */
export function RegisterTeamSheet({ hackathonId, teams: now, teamSize, offered, ...sheet }: RegisterTeamSheetProps) {
  const t = useTranslations('hackathons')
  const tUi = useTranslations('ui')
  const [pending, act] = useAct()
  const footer = useRef<HTMLDivElement>(null)

  // A team that is registered leaves the list, and the offer goes with it: until the sheet has slid out it shows what was
  // confirmed
  const [confirmed, setConfirmed] = useState<LedTeam[]>(now)
  const done = pending || !sheet.open
  const teams = done || now.length === 0 ? confirmed : now
  const fitting = teams.filter(({ fits }) => fits)
  const others = teams.filter(({ fits }) => !fits)
  const [chosen, setChosen] = useState<string | null>(null)
  const team = fitting.find(({ id }) => id === chosen) ?? fitting[0]
  const canRegister = team !== undefined && (offered || done)
  const acted = useNextFocus(footer, canRegister, false)

  const register = () => {
    if (!team || !sheet.open) return // a second tap while the sheet slides out
    setConfirmed(now)
    acted()
    void act(() => registerTeam({ hackathonId, teamId: team.id }), { onOk: sheet.onClose })
  }

  return (
    <Sheet
      {...sheet}
      dismissible={!pending}
      art="trophy"
      title={fitting.length > 1 ? t('pickTeam') : t('registerSheetTitle', { team: (team ?? teams[0])?.name ?? '' })}
      description={canRegister && t('registerSheetBody')}
      footer={
        <div ref={footer} className="flex flex-col gap-2">
          {canRegister && (
            <Button block loading={pending} onClick={register} data-testid="register-confirm">
              {t('register')}
            </Button>
          )}
          <Button variant={canRegister ? 'ghost' : 'soft'} block disabled={pending} onClick={sheet.onClose}>
            {canRegister ? tUi('cancel') : tUi('close')}
          </Button>
        </div>
      }
      data-testid="register-sheet"
    >
      {fitting.length > 1 && (
        <fieldset role="radiogroup" className="flex min-w-0 flex-col gap-2">
          <legend className="sr-only">{t('pickTeam')}</legend>
          {fitting.map(({ id, name }) => (
            <OptionRow
              key={id}
              type="radio"
              name="hackathon-team"
              inputValue={id}
              label={name}
              checked={id === team?.id}
              onChange={() => setChosen(id)}
              data-testid="register-team"
              data-id={id}
            />
          ))}
        </fieldset>
      )}
      {team && <TeamPeople people={team.members} />}
      {others.length > 0 && (
        <ul className="flex flex-col gap-1 text-small text-muted" data-testid="register-unfit">
          {others.map(({ id, name, size }) => (
            <li key={id} className="wrap-anywhere">
              {name} · {t('teamOutOfRange', { n: size, range: sizeRange(teamSize) })}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
