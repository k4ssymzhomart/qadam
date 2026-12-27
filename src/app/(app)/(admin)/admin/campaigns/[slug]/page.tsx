import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { BentoGrid } from '@/components/shell/bento-grid'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { CoordinatorsCard } from '@/features/launch/components/admin/coordinators-card'
import { DangerCard } from '@/features/launch/components/admin/danger-card'
import { ExportCard } from '@/features/launch/components/admin/export-card'
import { FindCard } from '@/features/launch/components/admin/find-card'
import { LiveCampaign } from '@/features/launch/components/admin/live-campaign'
import { ProbeCard } from '@/features/launch/components/admin/probe-card'
import { SettingsCard } from '@/features/launch/components/admin/settings-card'
import { StatsCard } from '@/features/launch/components/admin/stats-card'
import { StatusCard } from '@/features/launch/components/admin/status-card'
import { getCampaignAdmin, getCampaignFormOptions } from '@/features/launch/queries'
import { campaignTexts } from '@/i18n/client-namespaces'
import type { Locale } from '@/i18n/locales'
import { MoreTexts } from '@/i18n/more-texts'
import { requireOnboarded } from '@/lib/auth/viewer'

/** The same words for every campaign: a title in the tab would stay in the browser's history. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('launch.admin'))('listTitle')} · ${brand.name}` }
}

/**
 * /admin/campaigns/[slug] (docs/02 §7.28, docs/04 §4.10) [F5.3]: one launch, for the admin and for the school_admin of its
 * school, who sees neither the settings nor the danger zone. The database refuses the same people (P6-S1).
 */
export default async function CampaignPage({ params }: PageProps<'/admin/campaigns/[slug]'>) {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin && !viewer.isSchoolAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const [{ slug }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  const campaign = await getCampaignAdmin(viewer, slug, locale)
  if (!campaign) notFound()
  if (campaign === 'forbidden') return <NoAccess viewer={viewer} reason="wrongRole" />

  const { id, schoolId, settings, testData } = campaign
  const options =
    settings &&
    (await getCampaignFormOptions(viewer, locale, { schoolId, initiativeId: settings.initiative_id || null }))
  return (
    <div className="lg:min-h-dvh lg:bg-mist" data-testid="campaign">
      <AppHeader
        variant="pushed"
        onMist
        title={campaign.title}
        back={viewer.isAdmin ? '/admin/campaigns' : '/teacher/school?view=campaigns'}
      />
      <MoreTexts names={campaignTexts}>
        <LiveCampaign campaignId={id} first={campaign.stats}>
          <BentoGrid className="lg:pt-6">
            <StatusCard campaign={campaign} isAdmin={viewer.isAdmin} />
            <StatsCard scans={campaign.scans} />
            <CoordinatorsCard campaignId={id} schoolId={schoolId} coordinators={campaign.coordinators} />
            <ProbeCard campaign={campaign} gone={testData?.coupons === 0} />
            <FindCard campaignId={id} isAdmin={viewer.isAdmin} />
            {settings && options && <SettingsCard campaignId={id} settings={settings} options={options} />}
            {testData && <DangerCard campaign={campaign} testData={testData} />}
            <ExportCard slug={campaign.slug} alone={!viewer.isAdmin} />
          </BentoGrid>
        </LiveCampaign>
      </MoreTexts>
    </div>
  )
}
