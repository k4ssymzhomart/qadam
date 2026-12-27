import type { Viewer } from '@/lib/auth/viewer'
import { telegramBot } from '../config'
import { STAFF_GROUP_NAMES, STUDENT_GROUP_NAMES, type NotificationGroupName } from '../groups'
import { getNotificationPrefs, getTelegramState } from '../queries'
import { NotificationsSection } from './notifications-section'

/** Committees and the admin have «Присылать в Telegram» only (P7-S10). */
const groupsOf = ({ role }: Viewer): NotificationGroupName[] =>
  role === 'student' ? STUDENT_GROUP_NAMES : role === 'teacher' || role === 'school_admin' ? STAFF_GROUP_NAMES : []

/** «Уведомления» of /me/settings. All of it is about Telegram, so a deployment without a bot has no such section. */
export async function NotificationSettings({ viewer }: { viewer: Viewer }) {
  // The preferences stand in a row that comes with the onboarding.
  if (!viewer.onboarded || !telegramBot()) return null
  const [{ link }, prefs] = await Promise.all([getTelegramState(viewer), getNotificationPrefs(viewer)])
  return <NotificationsSection role={viewer.role} link={link} prefs={prefs} groups={groupsOf(viewer)} />
}
