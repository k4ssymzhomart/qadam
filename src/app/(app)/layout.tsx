import type { Metadata } from 'next'
import { unstable_rethrow } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { ToastProvider } from '@/components/ui/toast'
import { brand } from '@/config/brand'
import { ActivityPing } from '@/features/analytics/components/activity-ping'
import { DeviceOwner } from '@/features/auth/components/device-owner'
import { DeletionPendingScreen } from '@/features/privacy/components/deletion-pending-screen'
import { OpenedFromTelegram } from '@/features/telegram/components/opened-from-telegram'
import { appTexts } from '@/i18n/client-namespaces'
import { MoreTexts } from '@/i18n/more-texts'
import { getViewer, requireViewer, type Viewer } from '@/lib/auth/viewer'

/**
 * A profile that cannot be read is no reason to fail here, above the error pages of all the parts: the page below asks the
 * same question and fails in its own place, where a coupon kept on this phone for example is still shown.
 */
async function ifRead(viewer: Promise<Viewer | null>): Promise<Viewer | null> {
  try {
    return await viewer
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}

/**
 * The deletion screen replaces every page below, but their `generateMetadata` still runs. A template without `%s` stands
 * in for each of their titles; a `<title>` in the screen itself would lose to the page's, which React mounts later.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (!(await ifRead(getViewer()))?.deletionRequestedAt) return {}
  const title = `${(await getTranslations('settings'))('deletePendingTab')} · ${brand.name}`
  return { title: { template: title, default: title } }
}

// Everything signed-in (P2 §5.5 guards). The groups below check the role; RLS checks the data.
export default async function SignedInLayout({ children }: LayoutProps<'/'>) {
  const viewer = await ifRead(requireViewer())
  const owner = viewer && <DeviceOwner viewerId={viewer.id} />
  if (viewer?.deletionRequestedAt)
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
        {viewer?.onboarded && <ActivityPing />}
        <OpenedFromTelegram />
        {children}
      </ToastProvider>
    </MoreTexts>
  )
}
