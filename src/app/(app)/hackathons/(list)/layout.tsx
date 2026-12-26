import { redirect } from 'next/navigation'
import { ViewerShell } from '@/components/shell/no-access-screen'
import { roleHome } from '@/lib/auth/routes'
import { requireOnboarded, requireViewer } from '@/lib/auth/viewer'

/**
 * The list is a segment of the student's «Проекты»; the staff has its own one under «События» (P4 §6). Decided here, above
 * `loading.tsx`: once a skeleton has been sent, a redirect would come after a flash of the wrong page.
 */
export default async function HackathonsLayout({ children }: LayoutProps<'/hackathons'>) {
  const viewer = await requireViewer()
  if (viewer.role !== 'student') redirect(viewer.isStaff ? '/teacher/hackathons' : roleHome(viewer))
  return <ViewerShell viewer={await requireOnboarded({ roleHint: 'student' })}>{children}</ViewerShell>
}
