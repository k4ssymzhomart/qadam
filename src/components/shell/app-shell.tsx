import type { ReactNode } from 'react'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { SkipLink } from '@/components/ui/skip-link'
import { Toaster, ToastProvider } from '@/components/ui/toast'
import type { ArtName } from '@/config/art'
import type { NavRole } from '@/config/nav'
import { Rail } from './rail'
import { TabBar } from './tab-bar'

type AppShellProps = {
  role: NavRole
  /** feeds the rail Avatar */
  profile: { name: string; preset?: ArtName }
  /** defaults to the current route (the dev gallery passes a sample path) */
  pathname?: string
  /** nav keys with the badge dot */
  badges?: string[]
  children: ReactNode
}

/** Signed-in shell (docs/02 §6.1–§6.4, P1 §6.3): TabBar below 768 px, Rail from 768 px. Pages render their AppHeader. */
export function AppShell({ role, profile, pathname, badges, children }: AppShellProps) {
  return (
    <ToastProvider>
      <SkipLink />
      <OfflineBanner />
      <main id="main" className="min-h-dvh pb-(--tabbar-h) md:pb-0 md:pl-rail">
        {children}
      </main>
      <TabBar role={role} pathname={pathname} badges={badges} />
      <Rail role={role} profile={profile} pathname={pathname} badges={badges} />
      <Toaster placement="tabbar" />
    </ToastProvider>
  )
}
