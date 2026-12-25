import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { InitiativeFormScreen } from '@/features/volunteer/components/initiative-form-screen'
import { ProposalNeedsSchool } from '@/features/volunteer/components/proposal-needs-school'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('volunteer.form'))('newTitle')} · ${brand.name}` }
}

/** /volunteer/new (docs/02 §7.19): a student proposes an action; `?edit=` continues an own draft or proposal. */
export default async function NewProposalPage({ searchParams }: PageProps<'/volunteer/new'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  if (!viewer.isStudentMember) return <ProposalNeedsSchool declined={viewer.membershipDeclined} />
  const [{ edit }, locale] = await Promise.all([searchParams, getLocale() as Promise<Locale>])
  return (
    <InitiativeFormScreen
      viewer={viewer}
      locale={locale}
      {...(edit === undefined ? { purpose: 'create' } : { purpose: 'edit', id: String(edit) })}
    />
  )
}
