'use client'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { reportClientError } from './actions'
import { routePattern } from './route-pattern'

/** What this visit has reported already: the same failure once, however often it is shown or tried again. */
const reported = new Set<string>()

const digestOf = (error: unknown) =>
  typeof error === 'object' && error !== null && 'digest' in error && typeof error.digest === 'string'
    ? error.digest
    : undefined

/**
 * Tells the server that a page failed (P7 §5.10): which page as a pattern, what kind of error, Next's number of it. Never the
 * message, which may hold anything. A report that fails is forgotten: this runs on error pages and may not cause another.
 */
export function useErrorReport(error: unknown): void {
  const path = usePathname() as string | null // null where the root layout itself failed (app/global-error.tsx)
  useEffect(() => {
    const report = {
      route: routePattern(path ?? window.location.pathname),
      name: error instanceof Error ? error.name.slice(0, 60) : typeof error,
      digest: digestOf(error)?.slice(0, 64),
    }
    const key = `${report.route} ${report.name} ${report.digest}`
    if (reported.has(key)) return
    reported.add(key)
    reportClientError(report).catch(() => {})
  }, [error, path])
}
