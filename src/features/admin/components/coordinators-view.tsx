import { useTranslations } from 'next-intl'
import { EmptyState } from '@/components/ui/empty-state'
import { SettingsSection } from '@/components/ui/settings-section'
import type { GrantOptions, GrantRow } from '../types'
import { GrantButton, GrantItem } from './grants'

type CoordinatorsViewProps = { grants: GrantRow[]; options: GrantOptions; schoolId?: string }

/** «Координаторы»: live statuses only; an expired one leaves the list by itself [ROLE5]. */
export function CoordinatorsView({ grants, options, schoolId }: CoordinatorsViewProps) {
  const t = useTranslations('teacher.school')
  return (
    <SettingsSection card title={`${t('coordinators')} · ${grants.length}`} data-testid="school-coordinators">
      <GrantButton options={options} schoolId={schoolId} />
      {grants.length === 0 ? (
        <EmptyState size="section" art="pegboard" title={t('noGrants')} className="mt-3" />
      ) : (
        <ul className="mt-3">
          {grants.map((g) => (
            <GrantItem key={g.id} grant={g} />
          ))}
        </ul>
      )}
    </SettingsSection>
  )
}
