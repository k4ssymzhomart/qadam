import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { LegalDocument } from '@/components/legal/legal-document'
import { PublicShell } from '@/components/shell/public-shell'
import { brand } from '@/config/brand'

// Indexable (docs/03 §18.6); draft text awaiting the school's sign-off (P1 §6.6).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('privacy.policy')
  return { title: `${t('title')} · ${brand.name}`, robots: { index: true, follow: true } }
}

export default function PrivacyPage() {
  return (
    <PublicShell>
      <LegalDocument doc="policy" />
    </PublicShell>
  )
}
