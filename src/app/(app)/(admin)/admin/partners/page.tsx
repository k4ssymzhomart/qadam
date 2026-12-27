import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { AddPartner } from '@/features/admin/components/partner-form'
import { PartnerList } from '@/features/admin/components/partner-list'
import { getPartners } from '@/features/admin/partners'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('partners')} · ${brand.name}` }
}

/** /admin/partners (P7-S3): new partners and their seals without a change of code [F4.2, P2.3]. */
export default async function PartnersPage() {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const locale = (await getLocale()) as Locale
  const [{ partners, schools, nextOrder }, t] = await Promise.all([getPartners(locale), getTranslations('nav')])
  return (
    <div className="min-h-[calc(100dvh-var(--tabbar-h))] bg-mist md:min-h-dvh" data-testid="admin-partners">
      <div className="bg-white lg:bg-transparent">
        <AppHeader variant="root" title={t('partners')} />
      </div>
      <div className="flex flex-col items-start gap-6 px-page py-6 max-[359px]:px-page-sm lg:max-w-app lg:px-page-lg">
        <AddPartner nextOrder={nextOrder} />
        <PartnerList partners={partners} schools={schools} />
      </div>
    </div>
  )
}
