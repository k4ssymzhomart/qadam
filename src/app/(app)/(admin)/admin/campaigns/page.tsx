import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { NewCampaign } from '@/features/launch/components/admin/campaign-form'
import { CampaignList } from '@/features/launch/components/admin/campaign-list'
import { getCampaignFormOptions, getCampaignList } from '@/features/launch/queries'
import { campaignListTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('launch.admin'))('listTitle')} · ${brand.name}` }
}

/** /admin/campaigns (P6-S1): every campaign for the admin, those of the own school for its school_admin [L1–L6]. */
export default async function CampaignsPage() {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin && !viewer.isSchoolAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const locale = (await getLocale()) as Locale
  const [campaigns, options, t] = await Promise.all([
    getCampaignList(viewer, locale),
    getCampaignFormOptions(viewer, locale),
    getTranslations('launch.admin'),
  ])
  return (
    <div className="min-h-[calc(100dvh-var(--tabbar-h))] bg-mist md:min-h-dvh" data-testid="admin-campaigns">
      <div className="bg-white lg:bg-transparent">
        <AppHeader variant="root" title={t('listTitle')} />
      </div>
      <div className="flex flex-col items-start gap-6 px-page py-6 max-[359px]:px-page-sm lg:max-w-app lg:px-page-lg">
        {viewer.isAdmin && (
          <MoreTexts names={campaignListTexts}>
            <NewCampaign options={options} />
          </MoreTexts>
        )}
        <div className="w-full rounded-card bg-white p-6">
          <CampaignList
            campaigns={campaigns}
            hint={viewer.isAdmin ? undefined : t('emptySchool', { brand: brand.name })}
          />
        </div>
      </div>
    </div>
  )
}
