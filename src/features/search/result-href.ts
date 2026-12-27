// Which screen a result opens (P5 §6.2.10). `global_search` gives everybody the address of the student's screen, and staff,
// committees and the admin cannot open those (docs/03 §5.13). Pure.
import { safeNext, type Role } from '@/lib/auth/routes'
import type { SearchSection } from './types'

/** The address the database has written, when it is one of ours */
function ownPath(url: string | null): string | null {
  const path = safeNext(url)
  return path === '/' ? null : path
}

/** null: this role has no screen for it, and the row is no link. */
export function resultHref(
  section: SearchSection,
  { id, url }: { id: string; url: string | null },
  role: Role,
): string | null {
  const isStudent = role === 'student'
  const isStaff = role === 'teacher' || role === 'school_admin'
  switch (section) {
    case 'initiatives':
      return isStudent ? ownPath(url) : isStaff ? `/teacher/initiatives/${id}` : `/explore/initiatives/${id}`
    case 'works':
      // A public work of another school has no review screen: the database gives its address in the showcase (G13)
      if (isStaff && !url?.startsWith('/explore/')) return `/teacher/reviews/${id}`
      return isStudent || isStaff ? ownPath(url) : `/explore/works/${id}`
    case 'hackathons':
      return `/hackathons/${id}`
    case 'teams':
      return isStudent ? ownPath(url) : null
    case 'profiles':
      return role === 'committee' ? ownPath(url) : null
  }
}
