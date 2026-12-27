import type { ReactNode } from 'react'
import { OfflineBanner } from '@/components/pwa/offline-banner'
import { SkipLink } from '@/components/ui/skip-link'
import { Toaster } from '@/components/ui/toast'
import type { ArtName } from '@/config/art'
import type { NavRole } from '@/config/nav'
import { UnreadWatch } from './notification-bell'
import { Rail } from './rail'
import { SearchShortcut } from './search-entry'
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

/**
 * Signed-in shell (docs/02 §6.1–§6.4, P1 §6.3): TabBar below 768 px, Rail from 768 px. Pages render their AppHeader.
 * A `FocusedPage` inside hides both bars. The toasts come from the provider in `(app)/layout.tsx`, which outlives the shell.
 */
export function AppShell({ role, profile, pathname, badges, children }: AppShellProps) {
  return (
    <>
      <SkipLink />
      <OfflineBanner />
      <UnreadWatch />
      <SearchShortcut />
      <main
        id="main"
        className="peer/main min-h-dvh pb-(--tabbar-h) has-data-focused-page:pb-0 has-data-focused-phone:pb-0 md:pb-0 md:pl-rail md:has-data-focused-page:pl-0"
      >
        {children}
      </main>
      <div className="peer-has-data-focused-page/main:hidden max-md:peer-has-data-focused-phone/main:hidden">
        <TabBar role={role} pathname={pathname} badges={badges} />
        <Rail role={role} profile={profile} pathname={pathname} badges={badges} />
      </div>
      <Toaster placement="tabbar" />
    </>
  )
}
