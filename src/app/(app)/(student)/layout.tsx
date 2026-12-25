import { NoAccessScreen, ViewerShell } from '@/components/shell/no-access-screen'
import { hasRole, requireOnboarded } from '@/lib/auth/viewer'

export default async function StudentLayout({ children }: LayoutProps<'/'>) {
  const viewer = await requireOnboarded({ roleHint: 'student' })
  if (!hasRole(viewer, 'student')) return <NoAccessScreen viewer={viewer} reason="wrongRole" />
  return <ViewerShell viewer={viewer}>{children}</ViewerShell>
}
