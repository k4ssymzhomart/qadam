import { bucket } from '@/features/analytics/buckets'

/** «Аружан С.»: what classmates see. The database derives the stored name the same way (student_display_name). */
export function shortName(first: string, last: string): string {
  const initial = last.trim().charAt(0).toLocaleUpperCase()
  return [first.trim(), initial && `${initial}.`].filter(Boolean).join(' ')
}

/** How long onboarding took, as a range of seconds. */
export const durationBucket = (ms: number): string => bucket(ms / 1000, [0, 30, 60, 120, 300])
