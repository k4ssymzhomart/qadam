import { notFound } from 'next/navigation'
import { insideTheApp } from '@/lib/visits'
import { readAction } from './read-action'

/** An action the reader may not see is a real 404 (P3 §4). */
export default async function ActionLayout({ children, params }: LayoutProps<'/volunteer/[id]'>) {
  if (!(await insideTheApp()) && !(await readAction((await params).id))) notFound()
  return children
}
