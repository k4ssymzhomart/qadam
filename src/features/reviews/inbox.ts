// What the teacher cabinet decides about its rows (P5 §6.2.1). Pure.
import { almatyToday } from '@/lib/almaty'
import type { Viewer } from '@/lib/auth/viewer'
import type { TeacherInbox } from './types'

const PRIMARY = { reviews: 'review', confirm: 'confirm' } as const

/** The one ink action: the oldest work, else the oldest list, else a new action */
export function pickPrimary({ sections }: Pick<TeacherInbox, 'sections'>): TeacherInbox['primary'] {
  for (const key of ['reviews', 'confirm'] as const) {
    const href = sections.find((section) => section.key === key)?.rows[0]?.href
    if (href) return { kind: PRIMARY[key], href }
  }
  return { kind: 'create', href: '/teacher/initiatives/new' }
}

/** «ждёт 2 дня»: midnights in Almaty since then. What has come today waits 0 days. */
export function waitingDays(fromIso: string, now: Date): number {
  const [from, to] = [new Date(fromIso), now].map((date) => Date.parse(almatyToday(date))) as [number, number]
  return Math.max(0, (to - from) / 86_400_000)
}

/** «Раунд 2»: how many times a work was sent, when it has come back so many times */
export const roundOf = (revisionCount: number): number => revisionCount + 1

/**
 * May this person confirm the list of an action **of their own school**? The words of `private.can_curate_initiative`, which
 * decides; the school is not compared here.
 */
export const isCurator = (
  initiative: { created_by: string | null; approved_by: string | null },
  viewer: Pick<Viewer, 'id' | 'isStaff' | 'isSchoolAdmin' | 'isAdmin'>,
): boolean =>
  viewer.isAdmin ||
  viewer.isSchoolAdmin ||
  (viewer.isStaff && (initiative.created_by === viewer.id || initiative.approved_by === viewer.id))
