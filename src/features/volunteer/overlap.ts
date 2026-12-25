import { toMs, type Instant } from '@/lib/almaty'

export type TimeSlot = { id: string; startsAt: Instant; endsAt: Instant }

/** The earliest of my actions at the same time as `candidate`. One may start the minute the other ends. */
export function findOverlap<T extends TimeSlot & { title: string }>(candidate: TimeSlot, mine: readonly T[]): T | null {
  const clashes = mine.filter(
    (other) =>
      other.id !== candidate.id &&
      toMs(other.startsAt) < toMs(candidate.endsAt) &&
      toMs(candidate.startsAt) < toMs(other.endsAt),
  )
  return clashes.sort((a, b) => toMs(a.startsAt) - toMs(b.startsAt))[0] ?? null
}
