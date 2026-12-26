import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { WorkEditor } from '@/features/works/components/work-editor'
import { readForm } from './read-form'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('projects'))('editTitle')} · ${brand.name}` }
}

/** /projects/[id]/edit (P4 §6): for the author and the team, in every status. */
export default async function EditWorkPage({ params }: PageProps<'/projects/[id]/edit'>) {
  const form = await readForm((await params).id)
  if (!form) notFound()
  // Another work is another page: nothing that was typed goes from one into the other
  return <WorkEditor key={form.values.id} form={form} />
}
