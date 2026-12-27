import { NoAccessScreen } from '@/components/shell/no-access-screen'
import { InboxShell } from '@/features/reviews/components/inbox-shell'
import { hasRole, requireOnboarded } from '@/lib/auth/viewer'

// Unconfirmed teachers pass: `/teacher` shows their status, every other page calls `staffGate`.
export default async function TeacherLayout({ children }: LayoutProps<'/teacher'>) {
  const viewer = await requireOnboarded({ roleHint: 'teacher' })
  if (!hasRole(viewer, 'teacher', 'school_admin')) return <NoAccessScreen viewer={viewer} reason="wrongRole" />
  return <InboxShell viewer={viewer}>{children}</InboxShell>
}
