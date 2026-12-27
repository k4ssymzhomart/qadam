import { ViewerShell } from '@/components/shell/no-access-screen'
import { PublicShell } from '@/components/shell/public-shell'
import { ToastProvider } from '@/components/ui/toast'
import { ActivityPing } from '@/features/analytics/components/activity-ping'
import { DeviceOwner } from '@/features/auth/components/device-owner'
import { committeeOnVerify } from '@/features/committee/verify-viewer'
import { verifyTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'

/**
 * The checks of a certificate are for everybody, with or without an account [F4.3]. Who asks only chooses the shell: a
 * committee keeps its tabs (docs/02 §6.3, §7.16), with what the signed-in layout gives to its other pages.
 */
export default async function VerifyLayout({ children }: LayoutProps<'/'>) {
  const committee = await committeeOnVerify()
  return (
    <MoreTexts names={verifyTexts}>
      {committee ? (
        <ToastProvider>
          <DeviceOwner viewerId={committee.id} />
          <ActivityPing />
          <ViewerShell viewer={committee}>{children}</ViewerShell>
        </ToastProvider>
      ) : (
        <PublicShell>{children}</PublicShell>
      )}
    </MoreTexts>
  )
}
