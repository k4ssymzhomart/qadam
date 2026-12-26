import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { ProjectsScreen } from '@/features/works/components/projects-screen'
import { parseProjects } from '@/features/works/feed-state'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('projects'))('title')} · ${brand.name}` }
}

/** `/projects` (docs/02 §7.9): works of the school and mine, team calls [F3.1, F3.2, G5]. */
export default async function ProjectsPage({ searchParams }: PageProps<'/projects'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  return <ProjectsScreen viewer={viewer} state={parseProjects(await searchParams)} />
}
