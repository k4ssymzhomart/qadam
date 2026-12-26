import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { readForm } from './read-form'

/** As for the page of the work: a visit by address waits here, above `loading.tsx`, so that somebody else's work is a 404. */
export default async function EditWorkLayout({ children, params }: LayoutProps<'/projects/[id]/edit'>) {
  const inApp = (await headers()).get('sec-fetch-dest') === 'empty'
  if (!inApp && !(await readForm((await params).id))) notFound()
  return children
}
