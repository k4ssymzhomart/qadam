import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { ToastProvider } from '@/components/ui/toast'
import { brand } from '@/config/brand'
import { ActivityPing } from '@/features/analytics/components/activity-ping'
import { DeviceOwner } from '@/features/auth/components/device-owner'
import { DeletionPendingScreen } from '@/features/privacy/components/deletion-pending-screen'
import { appTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'
import { getViewer, requireViewer } from '@/lib/auth/viewer'

/**
 * The deletion screen replaces every page below, but their `generateMetadata` still runs. A template without `%s` stands
 * in for each of their titles; a `<title>` in the screen itself would lose to the page's, which React mounts later.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (!(await getViewer())?.deletionRequestedAt) return {}
  const title = `${(await getTranslations('settings'))('deletePendingTab')} · ${brand.name}`
  return { title: { template: title, default: title } }
}

// Everything signed-in (P2 §5.5 guards). The groups below check the role; RLS checks the data.
export default async function SignedInLayout({ children }: LayoutProps<'/'>) {
  const viewer = await requireViewer()
  const owner = <DeviceOwner viewerId={viewer.id} />
  if (viewer.deletionRequestedAt)
    return (
      <MoreTexts names={appTexts}>
        {owner}
        <DeletionPendingScreen requestedAt={viewer.deletionRequestedAt} />
      </MoreTexts>
    )
  return (
    <MoreTexts names={appTexts}>
      {/* One for all the shells below: what is said before a redirect still stands on a page with a shell of its own */}
      <ToastProvider>
        {owner}
        {viewer.onboarded && <ActivityPing />}
        {children}
      </ToastProvider>
    </MoreTexts>
  )
}
