import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { SectionHeader } from '@/components/ui/section-header'
import { Tag } from '@/components/ui/tag'
import type { HackathonStatus, OrganiserTeam, OrganiserView } from '../types'
import { Disclosure } from './disclosure'
import { SubmissionFiles } from './submission-files'

/** Before that nobody expects materials */
const WITH_MATERIALS: readonly HackathonStatus[] = ['in_progress', 'judging', 'finished']

type OrganiserPanelProps = {
  view: OrganiserView
  status: HackathonStatus
  minTeamSize: number
  /** «Итоги», above the teams (P7-S4) */
  children?: ReactNode
}

/** The registered teams with their people and what they have handed in (P4-S16); for the organisers alone. */
export function OrganiserPanel({ view: { teams }, status, minTeamSize, children }: OrganiserPanelProps) {
  const t = useTranslations('hackathons.organiser')
  return (
    <section data-testid="organiser-panel">
      {children}
      <SectionHeader
        overline={children ? undefined : t('title')}
        title={t('teams', { n: teams.length })}
        className="mt-0"
      />
      {teams.length === 0 ? (
        <p className="text-body text-muted">{t('noTeams')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {teams.map((team) => (
            <TeamRow
              key={team.id}
              team={team}
              minTeamSize={minTeamSize}
              withMaterials={WITH_MATERIALS.includes(status)}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

type TeamRowProps = { team: OrganiserTeam; minTeamSize: number; withMaterials: boolean }
function TeamRow({ team, minTeamSize, withMaterials }: TeamRowProps) {
  const t = useTranslations('hackathons.organiser')
  const tTeams = useTranslations('teams')
  const { name, members, size, registeredAt, submittedAt, belowMin, submission } = team
  return (
    <li
      className="flex flex-col gap-3 py-5 first:pt-1 last:pb-0"
      data-testid="organiser-team"
      data-id={team.id}
      data-submitted={submittedAt !== null}
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-body-strong wrap-anywhere">{name}</h3>
        <p className="text-small text-muted">{t('registeredAt', { time: registeredAt })}</p>
        {submittedAt ? (
          <p className="text-small text-muted" data-testid="organiser-submitted">
            {t('submittedAt', { time: submittedAt })}
          </p>
        ) : (
          withMaterials && <p className="text-small text-muted">{t('notSubmitted')}</p>
        )}
        {submittedAt && !submission && (
          <p className="text-small" data-testid="organiser-work-gone">
            {t('workGone')}
          </p>
        )}
      </div>
      {belowMin && (
        <Tag
          label={t('belowMin', { n: size, min: minTeamSize })}
          glyph="alert"
          className="self-start"
          data-testid="organiser-below-min"
        />
      )}
      <ul className="flex flex-col gap-1" aria-label={tTeams('members')}>
        {members.map((person, i) => (
          <li key={i} className="flex flex-wrap gap-x-2 text-label">
            <span className="min-w-0 wrap-anywhere">{person.name ?? tTeams('member')}</span>
            {person.grade && <span className="text-muted">{person.grade}</span>}
          </li>
        ))}
      </ul>
      {submission && (
        <>
          {submission.description && (
            <Disclosure summary={<span className="text-label font-semibold">{t('solution')}</span>}>
              <p className="text-body whitespace-pre-line wrap-anywhere">{submission.description}</p>
            </Disclosure>
          )}
          <SubmissionFiles
            workId={submission.workId}
            files={submission.files}
            links={submission.links}
            label={`${name} · ${t('submittedAt', { time: submittedAt ?? '' })}`}
          />
        </>
      )}
    </li>
  )
}
