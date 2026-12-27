'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition, type ComponentProps } from 'react'

type Navigate = { preventDefault: () => void }

/**
 * The way to the page of a student. Making that page writes a line into the audit log, and the student reads it: it is asked
 * for by a click and never ahead of time, and a second tap (a double click, or somebody who has waited long) waits for the
 * page of the first one. For `Link`, and for a `Button` that is a link.
 */
export function useStudentLink(studentId: string) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const href = `/committee/students/${studentId}`
  return {
    href,
    prefetch: false,
    'aria-busy': pending || undefined,
    onNavigate: (event: Navigate) => {
      event.preventDefault()
      if (!pending) start(() => router.push(href))
    },
  } as const
}

type StudentLinkProps = { studentId: string } & Omit<ComponentProps<typeof Link>, 'href' | 'prefetch' | 'onNavigate'>

export function StudentLink({ studentId, ...rest }: StudentLinkProps) {
  return <Link {...rest} {...useStudentLink(studentId)} />
}
