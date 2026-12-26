import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { StatusScreen } from '@/components/ui/status-screen'
import { isArtName } from '@/config/art'
import { roleHome } from '@/lib/auth/routes'
import type { Viewer } from '@/lib/auth/viewer'
import { AppShell } from './app-shell'

export type NoAccessReason = 'wrongRole' | 'teacherPending' | 'schoolAdminOnly'

type ViewerShellProps = {
  viewer: Viewer
  /** nav keys with the badge dot, e.g. `inbox` */
  badges?: string[]
  children: ReactNode
}

/** The signed-in shell with this person's own tabs and avatar. */
export function ViewerShell({ viewer, badges, children }: ViewerShellProps) {
  const preset = isArtName(viewer.avatarPreset) ? viewer.avatarPreset : undefined
  return (
    <AppShell role={viewer.role} profile={{ name: viewer.displayName, preset }} badges={badges}>
      {children}
    </AppShell>
  )
}

/** For pages whose layout already renders the shell (`staffGate`). */
export function NoAccess({ viewer, reason }: { viewer: Viewer; reason: NoAccessReason }) {
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('errors')
  const tTeacher = useTranslations('teacher')
  const text = {
    wrongRole: tErrors('noAccessRole'),
    teacherPending: tTeacher('accessAfterConfirm'),
    schoolAdminOnly: tErrors('schoolAdminOnly'),
  }
  return (
    <StatusScreen
      kind="noAccess"
      data-testid="no-access"
      reason={text[reason]}
      action={{ href: roleHome(viewer), children: tCommon('home') }}
      className="min-h-[calc(100dvh-var(--tabbar-h))] md:min-h-dvh"
    />
  )
}

/** For layouts: a page of another role, shown inside the viewer's own shell (C7). */
export function NoAccessScreen(props: { viewer: Viewer; reason: NoAccessReason }) {
  return (
    <ViewerShell viewer={props.viewer}>
      <NoAccess {...props} />
    </ViewerShell>
  )
}
