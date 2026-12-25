import type { ReactNode } from 'react'
import { ViewerShell } from '@/components/shell/no-access-screen'
import { requireOnboarded } from '@/lib/auth/viewer'

/** The shell stays while the profile is read. A group, because /me/settings and /me/qr have frames of their own. */
export default async function ProfileLayout({ children }: { children: ReactNode }) {
  return <ViewerShell viewer={await requireOnboarded()}>{children}</ViewerShell>
}
