import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { readWork } from './read-work'

/**
 * The page shows its skeleton at once, and with the first byte the status of the answer is fixed. So a visit by address
 * waits here, above `loading.tsx`: a work the reader may not see is a real 404 (P4-S7). Inside the app nobody waits.
 * (Not `sec-fetch-dest`: a visit through the service worker has the one of any request.)
 */
export default async function WorkLayout({ children, params }: LayoutProps<'/projects/[id]'>) {
  const inApp = (await headers()).get('sec-fetch-mode') === 'cors'
  if (!inApp && !(await readWork((await params).id)).work) notFound()
  return children
}
