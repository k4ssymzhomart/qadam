import { expect, it } from 'vitest'
import { shouldShowCounters } from '@/features/stats/counters'

it.each([
  [{ hours: 10, works: 10, actions: 10 }, true],
  [{ hours: 1240.5, works: 85, actions: 32 }, true],
  [{ hours: 9.9, works: 85, actions: 32 }, false],
  [{ hours: 1240, works: 9, actions: 32 }, false],
  [{ hours: 1240, works: 85, actions: 9 }, false],
  [{ hours: 0, works: 0, actions: 0 }, false],
  [{ hours: Number.NaN, works: 85, actions: 32 }, false],
])('shows the numbers of the portal only when all three have ten: %j → %s', (counters, shown) => {
  expect(shouldShowCounters(counters)).toBe(shown)
})
