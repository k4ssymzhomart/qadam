import { useTranslations } from 'next-intl'
import { Art } from '@/components/ui/art'
import { ListRow } from '@/components/ui/list-row'
import { SettingsSection } from '@/components/ui/settings-section'
import { StatusPill } from '@/components/ui/status-pill'
import type { TeacherHackathon } from '../types'

/** The hackathons of the school (docs/02 §7.34); each row leads to the page with the organiser's panel. */
export function TeacherHackathonsList({ hackathons }: { hackathons: TeacherHackathon[] }) {
  const t = useTranslations('hackathons')
  return (
    <SettingsSection card title={t('title')} className="mt-6" data-testid="teacher-hackathons-list">
      <ul>
        {hackathons.map(({ id, href, title, status, dates, teams }) => (
          <ListRow
            key={id}
            as="li"
            data-id={id}
            data-testid="teacher-hackathon"
            href={href}
            leading={<Art name="trophy" size={28} />}
            label={title}
            sublabel={
              <>
                <span className="block">{dates}</span>
                <span className="flex flex-wrap pt-1.5">
                  <StatusPill kind="hackathon_status" status={status} label={t(`status.${status}`)} />
                </span>
              </>
            }
            value={t('teamsCount', { n: teams })}
          />
        ))}
      </ul>
    </SettingsSection>
  )
}
