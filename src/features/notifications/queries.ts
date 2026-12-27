// The list at /notifications (P3-S22). The words come from kinds.ts; RLS returns the reader's own rows only.
import 'server-only'
import { getTranslations } from 'next-intl/server'
import { isReason } from '@/features/reports/schemas'
import { roleLabel, roleWord } from '@/features/teams/roles'
import type { Locale } from '@/i18n/locales'
import { almatyDayStart } from '@/lib/almaty'
import type { Viewer } from '@/lib/auth/viewer'
import { formatCardDateTime, formatDate, formatNumber, formatShortDate, formatTime } from '@/lib/dates'
import { createClient } from '@/lib/supabase/server'
import { notificationHref, renderNotification, type NotificationFormat } from './kinds'
import type { NotificationGroup, NotificationRow } from './types'

const DAY = 86_400_000

export type NotificationList = {
  /** Only groups with rows, the newest first */
  groups: NotificationGroup[]
  /** What `markNotificationsRead` gets once the page is open */
  unreadIds: string[]
}

export async function getNotifications(
  viewer: Viewer,
  locale: Locale,
  { unreadOnly = false, limit = 50, now = new Date() }: { unreadOnly?: boolean; limit?: number; now?: Date } = {},
): Promise<NotificationList> {
  const supabase = await createClient()
  let query = supabase
    .from('notifications')
    .select('id, kind, payload, link, read_at, created_at')
    .eq('user_id', viewer.id)
  if (unreadOnly) query = query.is('read_at', null)
  const [{ data, error }, t, tTeams, tReason] = await Promise.all([
    query.order('created_at', { ascending: false }).order('id').limit(limit),
    getTranslations({ locale, namespace: 'notifications' }),
    getTranslations({ locale, namespace: 'teams' }),
    getTranslations({ locale, namespace: 'common.report.reason' }),
  ])
  if (error) throw new Error(`notifications: ${error.code}`)

  // Its payload is empty: the name of the school belongs to the reader's language.
  const school = data.some((n) => n.kind === 'membership.verified') ? await schoolName(viewer, locale) : null
  const format: NotificationFormat = {
    dateTime: (value) => formatCardDateTime(value, locale),
    date: (value) => formatDate(value, locale),
    time: (value) => formatTime(value, locale),
    hours: (value) => formatNumber(value, locale),
    role: (title) => roleLabel(title, tTeams),
    roleWord: (title) => roleWord(title, tTeams, locale),
    reason: (code) => (isReason(code) ? tReason(code) : null),
  }
  const today = almatyDayStart(now).getTime()
  const groups: NotificationGroup[] = (['today', 'yesterday', 'earlier'] as const).map((key) => ({ key, rows: [] }))
  for (const n of data) {
    const at = Date.parse(n.created_at)
    const age = at >= today ? 0 : at >= today - DAY ? 1 : 2
    const payload = n.kind === 'membership.verified' ? { school } : n.payload
    const row: NotificationRow = {
      id: n.id,
      kind: n.kind,
      ...renderNotification(n.kind, payload, t, format),
      timeLabel: age === 2 ? formatShortDate(at, locale) : formatTime(at, locale),
      unread: n.read_at === null,
      href: notificationHref(n.link),
    }
    groups[age]!.rows.push(row)
  }
  return {
    groups: groups.filter((group) => group.rows.length > 0),
    unreadIds: data.filter((n) => n.read_at === null).map((n) => n.id),
  }
}

async function schoolName(viewer: Viewer, locale: Locale): Promise<string | null> {
  if (!viewer.schoolId) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('schools')
    .select('name_ru, name_kk, name_en')
    .eq('id', viewer.schoolId)
    .maybeSingle()
  return data && (data[`name_${locale}`] ?? data.name_ru)
}
