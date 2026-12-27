// The one ink action of /home (docs/02 §7.5, order: docs/01 §4.2.1).
import type { ArtName } from '@/config/art'
import { categories, type Category } from '@/config/categories'
import type { SignupStatus } from '@/features/volunteer/types'
import { almatyToday, toMs, type Instant } from '@/lib/almaty'

export type HomePill =
  | { kind: 'scanner'; href: '/scan' | `/scan?initiative=${string}`; art: ArtName }
  | { kind: 'coupon'; href: `/me/coupon?c=${string}`; art: ArtName } // «Твой купон в буфет готов»
  | { kind: 'eventQr'; href: '/me/qr'; art: ArtName; title: string } // «Скоро: {title}»
  | { kind: 'confirmSchool'; art: ArtName } // opens ConfirmSchoolSheet
  | { kind: 'reviseWork'; href: `/projects/${string}`; art: ArtName } // «Учитель вернул работу»: the page with the feedback
  | { kind: 'continueDraft'; href: `/projects/${string}/edit`; art: ArtName } // «Черновик ждёт»
  | { kind: 'findAction'; href: '/volunteer'; art: ArtName } // no signups yet: «Начни с одной акции»
  | { kind: 'nextAction'; href: '/volunteer'; art: ArtName } // «Что дальше?»

export type HomePillInput = {
  /** `scansToday()`: a grant for a campaign whose coupons are redeemed today */
  liveCampaignGrant?: boolean
  /** `getActiveCoupon()`: a coupon that can still be used in a live campaign */
  activeCoupon?: { slug: string } | null
  membershipUnconfirmed: boolean
  /** `getLiveScanTargets()`: a school or initiative grant alone, on a day without actions, opens no scanner. */
  scanTargets?: readonly { id: string }[]
  /** `findEventSoon()` */
  eventSoon?: { title: string; category: Category } | null
  /** `getWorkSteps()`: a work of mine that a teacher has returned */
  needsRevision?: { id: string } | null
  /** `getWorkSteps()`: a draft of mine */
  draft?: { id: string } | null
  /** The student has joined an action before */
  hasSignups?: boolean
}

export function pickHomePill(input: HomePillInput): HomePill {
  const targets = input.scanTargets ?? []
  if (input.liveCampaignGrant || targets.length > 0) {
    // One action to mark is what a coordinator is needed for now; everything else /scan decides itself (P6 §1).
    const only = targets.length === 1 ? targets[0] : undefined
    return { kind: 'scanner', href: only ? `/scan?initiative=${only.id}` : '/scan', art: 'pegboard' }
  }
  if (input.activeCoupon) return { kind: 'coupon', href: `/me/coupon?c=${input.activeCoupon.slug}`, art: 'gift' }
  if (input.eventSoon) {
    const { title, category } = input.eventSoon
    return { kind: 'eventQr', href: '/me/qr', art: categories.find((c) => c.key === category)?.art ?? 'nametag', title }
  }
  if (input.membershipUnconfirmed) return { kind: 'confirmSchool', art: 'gradcap' }
  if (input.needsRevision)
    return { kind: 'reviseWork', href: `/projects/${input.needsRevision.id}`, art: 'highlighter' }
  if (input.draft) return { kind: 'continueDraft', href: `/projects/${input.draft.id}/edit`, art: 'lightbulb' }
  if (input.hasSignups) return { kind: 'nextAction', href: '/volunteer', art: 'stairs' }
  return { kind: 'findAction', href: '/volunteer', art: 'compass' }
}

/**
 * Rule 1 says «Сегодня ты на сканере»: from the day the buffet begins to take coupons until it ends. The status is given
 * days before, for practice; the row in /me leads to the scanner all the while.
 */
export const scansToday = (campaigns: readonly { startsAt: Instant | null; endsAt: Instant | null }[], now: Date) =>
  campaigns.some(
    ({ startsAt, endsAt }) =>
      (!startsAt || almatyToday(new Date(startsAt)) <= almatyToday(now)) && (!endsAt || now.getTime() < toMs(endsAt)),
  )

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
