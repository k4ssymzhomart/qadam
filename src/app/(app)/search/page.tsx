import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { SearchScreen } from '@/features/search/components/search-screen'
import { sectionsFor } from '@/features/search/sections'
import { roleHome } from '@/lib/auth/routes'
import { requireViewer } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('ui'))('search')} · ${brand.name}` }
}

/** /search for every role (P5-S14). */
export default async function SearchPage() {
  const viewer = await requireViewer()
  return (
    <SearchScreen
      viewerId={viewer.id}
      sections={sectionsFor(viewer)}
      student={viewer.role === 'student'}
      home={roleHome(viewer)}
    />
  )
}
