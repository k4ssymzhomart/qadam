import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { AppHeader } from '@/components/shell/app-header'
import { NoAccess } from '@/components/shell/no-access-screen'
import { brand } from '@/config/brand'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('overview')} · ${brand.name}` }
}

export default async function AdminPage() {
  const viewer = await requireOnboarded()
  if (!viewer.isAdmin) return <NoAccess viewer={viewer} reason="wrongRole" />
  const t = await getTranslations('nav')
  return <AppHeader variant="root" title={t('overview')} />
}
