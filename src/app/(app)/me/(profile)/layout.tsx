import type { ReactNode } from 'react'
import { InboxShell } from '@/features/reviews/components/inbox-shell'
import { requireOnboarded } from '@/lib/auth/viewer'

/** The shell stays while the profile is read. A group, because /me/settings and /me/qr have frames of their own. */
export default async function ProfileLayout({ children }: { children: ReactNode }) {
  return <InboxShell viewer={await requireOnboarded()}>{children}</InboxShell>
}
