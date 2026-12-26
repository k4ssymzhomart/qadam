import { useTranslations } from 'next-intl'
import { Avatar } from '@/components/ui/avatar'
import type { TeamPerson } from '../types'

/** Who is in a team. The page and the question before the registration show the same faces. */
export function TeamPeople({ people }: { people: TeamPerson[] }) {
  const t = useTranslations('teams')
  return (
    <ul className="flex flex-col gap-2" aria-label={t('members')} data-testid="team-people">
      {people.map(({ name, avatar }, i) => {
        const shown = name ?? t('member')
        return (
          <li key={i} className="flex items-center gap-3 text-body">
            <Avatar name={shown} preset={avatar ?? undefined} size={32} decorative />
            <span className="min-w-0 wrap-anywhere">{shown}</span>
          </li>
        )
      })}
    </ul>
  )
}
