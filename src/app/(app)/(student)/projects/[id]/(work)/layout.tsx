import { notFound } from 'next/navigation'
import { insideTheApp } from '@/lib/visits'
import { readWork } from './read-work'

/** A work the reader may not see is a real 404 (P4-S7). */
export default async function WorkLayout({ children, params }: LayoutProps<'/projects/[id]'>) {
  if (!(await insideTheApp()) && !(await readWork((await params).id)).work) notFound()
  return children
}
