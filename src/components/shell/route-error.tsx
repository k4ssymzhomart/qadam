'use client'
import { useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { StatusScreen } from '@/components/ui/status-screen'
import { useErrorReport } from '@/features/analytics/use-error-report'

/**
 * A page that failed (P3 §6). Every folder whose layout draws the bars exports it as its `error.tsx`, so they stay.
 * `retry` asks the server again; Next's `reset` would render the failed answer once more. The failure is reported from here.
 */
export function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('common')
  const [pending, start] = useTransition()
  useErrorReport(error)
  return (
    <StatusScreen
      kind="error"
      action={{ onClick: () => start(retry), loading: pending, children: t('retry') }}
      className="min-h-[calc(100dvh-var(--tabbar-h))] md:min-h-dvh"
    />
  )
}
