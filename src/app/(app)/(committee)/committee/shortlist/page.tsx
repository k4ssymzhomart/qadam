import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { toggleShortlist } from '@/features/committee/actions'
import { SeatRevoked } from '@/features/committee/components/seat-revoked'
import { ShortlistScreen } from '@/features/committee/components/shortlist-screen'
import { getShortlist } from '@/features/committee/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('nav'))('shortlist')} · ${brand.name}` }
}

/** `/committee/shortlist` (docs/02 §7.22): only its owner sees it, and no student is told about a visit [FLOW4]. */
export default async function ShortlistPage() {
  // Going from tab to tab does not ask the layout again.
  const viewer = await requireOnboarded({ roleHint: 'committee' })
  if (!viewer.isCommittee) return <SeatRevoked />
  const students = await getShortlist(viewer, (await getLocale()) as Locale)
  return <ShortlistScreen viewerId={viewer.id} students={students} star={toggleShortlist} />
}
