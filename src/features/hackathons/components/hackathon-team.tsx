import { useTranslations } from 'next-intl'
import { SectionHeader } from '@/components/ui/section-header'
import { TextLink } from '@/components/ui/text-link'
import type { MyHackathonTeam } from '../types'
import { TeamPeople } from './team-people'

/** My team in this hackathon; its name leads to the page of the team. */
export function HackathonTeam({ team: { id, name, members } }: { team: MyHackathonTeam }) {
  const t = useTranslations('hackathons')
  return (
    <section className="mt-2" data-testid="hackathon-team" data-id={id}>
      <SectionHeader title={t('myTeam')} className="mt-0" />
      <div className="flex flex-col gap-2">
        <TextLink href={`/teams/${id}`} className="max-w-full self-start text-body-strong wrap-anywhere">
          {name}
        </TextLink>
        <TeamPeople people={members} />
      </div>
    </section>
  )
}
