import { ActivityPing } from '@/features/analytics/components/activity-ping'
import { DeletionPendingScreen } from '@/features/privacy/components/deletion-pending-screen'
import { requireViewer } from '@/lib/auth/viewer'

// Everything signed-in (P2 §5.5 guards). The groups below check the role; RLS checks the data.
export default async function SignedInLayout({ children }: LayoutProps<'/'>) {
  const viewer = await requireViewer()
  if (viewer.deletionRequestedAt) return <DeletionPendingScreen requestedAt={viewer.deletionRequestedAt} />
  return (
    <>
      {viewer.onboarded && <ActivityPing />}
      {children}
    </>
  )
}
