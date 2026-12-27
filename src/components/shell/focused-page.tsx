import type { ReactNode } from 'react'
import { FocusedFlowBoundary } from '@/components/pwa/install-provider'

/**
 * A focused flow on a page of the signed-in shell (docs/02 §6.2 rule 4), such as the form of an action: `AppShell` takes
 * its navigation away while this is on the page. The shell's toasts stay, so what the flow says while it closes is read
 * on the next page. Pages outside the role layouts use `FocusedShell`.
 * `phoneOnly`: from 768 px the rail stays, as beside the three panes of a review.
 */
export function FocusedPage({ phoneOnly = false, children }: { phoneOnly?: boolean; children: ReactNode }) {
  return (
    <FocusedFlowBoundary>
      <div
        data-focused-page={!phoneOnly || undefined}
        data-focused-phone={phoneOnly || undefined}
        className="flex min-h-dvh flex-col"
      >
        {children}
      </div>
    </FocusedFlowBoundary>
  )
}
