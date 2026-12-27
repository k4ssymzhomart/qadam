import { StarsOwner } from '@/components/committee/stars'
import { NoAccessScreen, ViewerShell } from '@/components/shell/no-access-screen'
import { SeatRevoked } from '@/features/committee/components/seat-revoked'
import { hasRole, requireOnboarded } from '@/lib/auth/viewer'

export default async function CommitteeLayout({ children }: LayoutProps<'/committee'>) {
  const viewer = await requireOnboarded({ roleHint: 'committee' })
  if (!hasRole(viewer, 'committee')) return <NoAccessScreen viewer={viewer} reason="wrongRole" />
  return (
    <ViewerShell viewer={viewer}>
      <StarsOwner viewerId={viewer.id} />
      {viewer.isCommittee ? children : <SeatRevoked />}
    </ViewerShell>
  )
}
