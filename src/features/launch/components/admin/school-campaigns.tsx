import { useTranslations } from 'next-intl'
import { SettingsSection } from '@/components/ui/settings-section'
import { brand } from '@/config/brand'
import type { CampaignListItem } from '../../types'
import { CampaignList } from './campaign-list'

/** «Кампании» of the school hub (P6-S1, docs/02 §7.34): its deputy head runs the launches, the admin sets them up. */
export function SchoolCampaigns({ campaigns }: { campaigns: CampaignListItem[] }) {
  const t = useTranslations()
  return (
    <SettingsSection card title={t('teacher.school.campaigns')} data-testid="school-campaigns">
      <CampaignList campaigns={campaigns} hint={t('launch.admin.emptySchool', { brand: brand.name })} />
    </SettingsSection>
  )
}
