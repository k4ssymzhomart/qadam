import type { ReactNode } from 'react'
import { FocusedFlowBoundary } from '@/components/pwa/install-provider'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { SkipLink } from '@/components/ui/skip-link'
import { Toaster, ToastProvider } from '@/components/ui/toast'

type FocusedShellProps = {
  /** `AppHeader variant="focused"` */
  header: ReactNode
  /** an `ActionBar` at the end of main */
  actionBar?: ReactNode
  children: ReactNode
}

/** Flows without navigation (docs/02 §6.1, §6.2 rule 4): no TabBar, no Rail, no install prompt. */
export function FocusedShell({ header, actionBar, children }: FocusedShellProps) {
  return (
    <ToastProvider>
      <FocusedFlowBoundary>
        <SkipLink />
        <OfflineBanner />
        {header}
        <main id="main" className="flex min-h-[calc(100dvh-var(--header-h))] flex-col">
          <div className="flex-1">{children}</div>
          {actionBar}
        </main>
        <Toaster placement={actionBar ? 'actionbar' : 'bottom'} />
      </FocusedFlowBoundary>
    </ToastProvider>
  )
}
