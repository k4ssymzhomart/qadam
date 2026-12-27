import { notFound } from 'next/navigation'
import { insideTheApp } from '@/lib/visits'
import { readTeam } from './read-team'

/** A team the reader may not see is a real 404 (P4 §6). */
export default async function TeamLayout({ children, params }: LayoutProps<'/teams/[id]'>) {
  if (!(await insideTheApp()) && !(await readTeam((await params).id)).team) notFound()
  return children
}
