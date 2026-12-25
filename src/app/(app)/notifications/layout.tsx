import { ViewerShell } from '@/components/shell/no-access-screen'
import { requireOnboarded } from '@/lib/auth/viewer'

/** The shell stays while the list is read. Every role has notifications, so there is no role check. */
export default async function NotificationsLayout({ children }: LayoutProps<'/notifications'>) {
  return <ViewerShell viewer={await requireOnboarded()}>{children}</ViewerShell>
}
