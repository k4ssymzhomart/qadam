import type { ReactNode } from 'react'
import { FocusedFlowBoundary } from '@/components/pwa/install-provider'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { SkipLink } from '@/components/ui/skip-link'
import { Toaster } from '@/components/ui/toast'

type FocusedShellProps = {
  /** `AppHeader variant="focused"` */
  header: ReactNode
  /** an `ActionBar` at the end of main */
  actionBar?: ReactNode
  /** the content brings its own bottom action, so toasts sit above it */
  inlineAction?: boolean
  children: ReactNode
}

/** Flows without navigation (docs/02 §6.1, §6.2 rule 4): no TabBar, no Rail, no install prompt. */
export function FocusedShell({ header, actionBar, inlineAction, children }: FocusedShellProps) {
  return (
    <FocusedFlowBoundary>
      <SkipLink />
      <OfflineBanner />
      {header}
      <main id="main" className="peer flex min-h-[calc(100dvh-var(--header-h))] flex-col">
        <div className="flex-1">{children}</div>
        {actionBar}
      </main>
      <Toaster
        placement={actionBar || inlineAction ? 'actionbar' : 'bottom'}
        // MomentLayout: its buttons stand in the middle, so the message goes to the edge and not to the height of a bar
        className="max-md:peer-has-data-moment:bottom-[calc(var(--safe-bottom)+0.75rem)]"
      />
    </FocusedFlowBoundary>
  )
}
