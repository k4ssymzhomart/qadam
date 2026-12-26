import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { z } from 'zod'
import { brand } from '@/config/brand'
import { BUILDER_PATH } from '@/features/works/builder-place'
import { NeedsSchoolPage } from '@/features/onboarding'
import { WorkBuilder } from '@/features/works/components/work-builder'
import { getWorkForm } from '@/features/works/queries'
import type { Locale } from '@/i18n/locales'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('projects'))('new')} · ${brand.name}` }
}

/** /projects/new (P4 §6): `?hackathon=` starts a work for a hackathon, `?draft=` goes on with a draft after a reload. */
export default async function NewWorkPage({ searchParams }: PageProps<'/projects/new'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  if (!viewer.isStudentMember) {
    const t = await getTranslations('projects')
    const page = { title: t('new'), body: t('verifyBody'), close: '/projects', declined: viewer.membershipDeclined }
    return <NeedsSchoolPage {...page} data-testid="work-needs-school" />
  }
  const [{ draft, hackathon }, locale] = await Promise.all([searchParams, getLocale() as Promise<Locale>])
  const form = await getWorkForm(
    viewer,
    { id: z.uuid().safeParse(draft).data, hackathonId: z.uuid().safeParse(hackathon).data },
    locale,
  )
  // No work of mine has this address: it was deleted, or it never was mine
  if (!form || (draft !== undefined && draft !== form.values.id)) redirect(BUILDER_PATH)
  const { values, status, signature } = form
  // The editor shows what the teacher has written, and it knows that only the author signs. A work that was sent stays here
  // until the browser leaves: `submitWork` renders this page again, and its answer must still find the builder.
  if (status === 'needs_revision' || !signature) redirect(`/projects/${values.id}/edit`)
  return <WorkBuilder form={form} />
}
