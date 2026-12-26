import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { CARD_LINK, Card } from '@/components/ui/card'
import { StatusPill } from '@/components/ui/status-pill'
import { Tag } from '@/components/ui/tag'
import { roleLabel } from '@/features/teams/roles'
import type { TeamCallItem } from '@/features/teams/types'

type TeamCallCardProps = {
  team: TeamCallItem
  titleAs?: 'h2' | 'h3'
  /** `li` inside a list */
  as?: 'div' | 'li'
}

/**
 * White: the soft fill of an info pill is the lilac of the card. With text at 200 % the words take five short lines, and
 * the corners of a pill would cut their letters.
 */
const PILL = 'bg-white @max-[14rem]:rounded-option'

/**
 * A team that looks for people (docs/02 §5.7.3), lilac on every page. No button: an application starts with the choice
 * of a role, on the team's page.
 */
export function TeamCallCard({ team, titleAs: Title = 'h3', as }: TeamCallCardProps) {
  const t = useTranslations('teams')
  const tProjects = useTranslations('projects')
  const { id, href, name, roles, members, max, state } = team
  const card = (
    <Card
      as="article"
      tone="lilac"
      interactive
      data-testid="team-call-card"
      data-id={id}
      className="@container h-full gap-3"
    >
      <div className="flex items-start gap-3.5 @max-[14rem]:flex-col @max-[14rem]:hyphens-auto">
        <Art name="puzzle" size={40} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 @max-[14rem]:w-full">
          <p className="text-small-strong text-violet-press">
            {state === 'closed' || team.looking === false ? tProjects('team') : t('looking')}
          </p>
          <Title className="text-heading wrap-break-word">
            <Link href={href} className={CARD_LINK}>
              <span className="line-clamp-2 @max-[17rem]:line-clamp-3 @max-[14rem]:line-clamp-none">{name}</span>
            </Link>
          </Title>
        </div>
      </div>
      {roles.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 @max-[14rem]:hyphens-auto" data-testid="team-call-roles">
          {roles.map(({ title, places }, i) => (
            // Two roles may have the same title
            <li key={`${i}:${title}`} className="flex max-w-full">
              <Tag tone="swap" label={`${roleLabel(title, t)} · ${places}`} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 @max-[14rem]:hyphens-auto">
        <span className="text-small text-muted">{t('membersOf', { n: members, max })}</span>
        {state === 'applied' && (
          <StatusPill kind="application_status" status="pending" label={t('applied')} className={PILL} />
        )}
        {state === 'member' && (
          <StatusPill kind="application_status" status="accepted" label={t('inTeam')} className={PILL} />
        )}
        {state === 'closed' && <Tag tone="swap" label={t('full')} className="text-muted" />}
      </div>
    </Card>
  )
  return as === 'li' ? <li>{card}</li> : card
}
