// The one ink action of /home (docs/02 §7.5, order: docs/01 §4.2.1). Rules 1, 3, 4 and 7 are built; P4 adds 5 and 6,
// P6 adds 2.
import type { ArtName } from '@/config/art'
import { categories, type Category } from '@/config/categories'
import type { SignupStatus } from '@/features/volunteer/types'
import { toMs, type Instant } from '@/lib/almaty'
import type { Database } from '@/lib/supabase/types'

export type HomePill =
  | { kind: 'scanner'; href: '/scan' | `/scan?initiative=${string}`; art: ArtName }
  | { kind: 'eventQr'; href: '/me/qr'; art: ArtName; title: string } // «Скоро: {title}»
  | { kind: 'confirmSchool'; art: ArtName } // opens ConfirmSchoolSheet
  | { kind: 'findAction'; href: '/volunteer'; art: ArtName } // no signups yet: «Начни с одной акции»
  | { kind: 'nextAction'; href: '/volunteer'; art: ArtName } // «Что дальше?»

export type HomePillInput = {
  /** A live campaign grant (`hasCampaignGrant`); P6 narrows it to campaigns that are open. */
  liveGrantToday: boolean
  membershipUnconfirmed: boolean
  /** `getLiveScanTargets()`: a school or initiative grant alone, on a day without actions, opens no scanner. */
  scanTargets?: readonly { id: string }[]
  /** `findEventSoon()` */
  eventSoon?: { title: string; category: Category } | null
  /** The student has joined an action before */
  hasSignups?: boolean
}

export function pickHomePill(input: HomePillInput): HomePill {
  const targets = input.scanTargets ?? []
  if (input.liveGrantToday || targets.length > 0) {
    // With a campaign grant /scan decides itself (P3 §0 item 7).
    const only = !input.liveGrantToday && targets.length === 1 ? targets[0] : undefined
    return { kind: 'scanner', href: only ? `/scan?initiative=${only.id}` : '/scan', art: 'pegboard' }
  }
  if (input.eventSoon) {
    const { title, category } = input.eventSoon
    return { kind: 'eventQr', href: '/me/qr', art: categories.find((c) => c.key === category)?.art ?? 'nametag', title }
  }
  if (input.membershipUnconfirmed) return { kind: 'confirmSchool', art: 'gradcap' }
  if (input.hasSignups) return { kind: 'nextAction', href: '/volunteer', art: 'stairs' }
  return { kind: 'findAction', href: '/volunteer', art: 'compass' }
}

export const hasCampaignGrant = (
  grants: readonly { scope: Database['public']['Enums']['coordinator_scope'] }[],
): boolean => grants.some((grant) => grant.scope === 'campaign')

const THREE_HOURS = 3 * 3_600_000

/** Rule 3: the earliest action I am registered for that starts within 3 hours or is running. */
export function findEventSoon<T extends { status: SignupStatus; startsAt: Instant; endsAt: Instant }>(
  mine: readonly T[],
  now: Date,
): T | null {
  const t = now.getTime()
  const soon = mine.filter(
    (e) => e.status === 'registered' && toMs(e.startsAt) - THREE_HOURS <= t && t < toMs(e.endsAt),
  )
  return soon.sort((a, b) => toMs(a.startsAt) - toMs(b.startsAt))[0] ?? null
}
