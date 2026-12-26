// For the guards of Server Actions (viewer.ts): the session ended while the page was open.
import 'server-only'
import { headers } from 'next/headers'
import { PAGE_HEADER, safeNext } from './routes'

/** `/login`, with the way back to the page of this request. Its path only: a query may hold what somebody typed. */
export async function loginHref(): Promise<string> {
  const page = safeNext((await headers()).get(PAGE_HEADER))
  // Next may hand an action on to another of its routes. The path is then a pattern, `/projects/[id]/edit`, and no address.
  return page === '/' || page.includes('[') ? '/login' : `/login?next=${encodeURIComponent(page)}`
}
