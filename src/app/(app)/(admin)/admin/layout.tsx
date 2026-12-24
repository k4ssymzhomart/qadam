import { NoAccessScreen, ViewerShell } from '@/components/shell/no-access-screen'
import { hasRole, requireOnboarded } from '@/lib/auth/viewer'

// A school_admin passes for the campaign pages of P6; the pages of P2 also check `isAdmin`.
export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const viewer = await requireOnboarded()
  if (!hasRole(viewer, 'admin', 'school_admin')) return <NoAccessScreen viewer={viewer} reason="wrongRole" />
  return <ViewerShell viewer={viewer}>{children}</ViewerShell>
}
