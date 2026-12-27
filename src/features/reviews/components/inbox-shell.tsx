import type { ReactNode } from 'react'
import { ViewerShell } from '@/components/shell/no-access-screen'
import type { Viewer } from '@/lib/auth/viewer'
import { getInboxDot } from '../queries'
import { ShellDot } from './inbox-dot'

/**
 * The shell with the dot on «Входящие» while something waits there (docs/02 §7.17): for the cabinet and for the pages that
 * staff share with everybody else, so the dot does not go out on the way. Nothing is asked for the other roles.
 */
export async function InboxShell({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  const waiting = await getInboxDot(viewer)
  return (
    <ViewerShell viewer={viewer} badges={waiting ? ['inbox'] : undefined}>
      <ShellDot lit={waiting}>{children}</ShellDot>
    </ViewerShell>
  )
}
