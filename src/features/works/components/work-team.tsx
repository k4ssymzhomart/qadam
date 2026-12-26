'use client'
import { useLocale, useTranslations } from 'next-intl'
import { useId } from 'react'
import { AvatarStack } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ListRow } from '@/components/ui/list-row'
import { TeamCallSheet } from '@/features/teams/components/team-call-sheet'
import { roleWord } from '@/features/teams/roles'
import { useSheet } from '@/lib/use-sheet'
import type { OwnWork, WorkPage } from '../types'

/** The team of a work: its name and people, on the way to its page. */
export function WorkTeam({ team }: { team: NonNullable<OwnWork['team']> }) {
  const t = useTranslations('teams')
  const people = team.members.map(({ name, avatar }) => ({ name: name ?? t('member'), preset: avatar ?? undefined }))
  const more = team.total - people.length
  return (
    <div>
      <ListRow
        href={`/teams/${team.id}`}
        label={team.name}
        sublabel={
          // Under the name, not beside it: with large text the pictures would leave no room for the words
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span aria-hidden="true" className="flex">
              <AvatarStack people={people} total={team.total} size={24} />
            </span>
            <span className="min-w-0">
              {people.map(({ name }) => name).join(', ')}
              {more > 0 && ` +${more}`}
            </span>
          </span>
        }
        data-testid="work-team"
        data-id={team.id}
      />
    </div>
  )
}

/** To readers outside the team: whom it still looks for, in the words of the card (`WorkCard`), and never its name (N5). */
export function WantedRole({ wanted: { teamId, role } }: { wanted: NonNullable<WorkPage['wanted']> }) {
  const t = useTranslations('projects')
  const tTeams = useTranslations('teams')
  const word = roleWord(role, tTeams, useLocale())
  return (
    <div>
      <ListRow href={`/teams/${teamId}`} label={t('wanted', { role: word })} data-testid="work-wanted" />
    </div>
  )
}

/** «Открыть набор в команду» for a work that has no team (P4-S9). An anonymous one says why it cannot. */
export function CallTeam({ workId, anonymous }: { workId: string; anonymous: boolean }) {
  const t = useTranslations('teams')
  const tBuilder = useTranslations('projects.builder')
  const call = useSheet<true>()
  const reasonId = useId()
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="soft"
        icon="plus"
        aria-disabled={anonymous || undefined}
        aria-describedby={anonymous ? reasonId : undefined}
        onClick={anonymous ? undefined : () => call.show(true)}
        data-testid="teamcall-open"
      >
        {t('open')}
      </Button>
      {anonymous && (
        <p id={reasonId} className="text-small text-muted">
          {tBuilder('anonymousNoTeam')}
        </p>
      )}
      {call.value && <TeamCallSheet {...call.sheet} context="work" workId={workId} />}
    </div>
  )
}
