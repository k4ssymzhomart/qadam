import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { brand } from '@/config/brand'
import { ProjectsScreen } from '@/features/works/components/projects-screen'
import { parseProjects } from '@/features/works/feed-state'
import { requireOnboarded } from '@/lib/auth/viewer'

export async function generateMetadata(): Promise<Metadata> {
  return { title: `${(await getTranslations('hackathons'))('title')} · ${brand.name}` }
}

/** `/hackathons` (docs/02 §7.9): «Проекты» with its third segment open [F3.3]. */
export default async function HackathonsPage() {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  return <ProjectsScreen viewer={viewer} state={parseProjects({}, 'hackathons')} />
}
