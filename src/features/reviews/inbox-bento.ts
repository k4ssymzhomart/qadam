// Where the cards of the inbox stand from 1200 px (docs/02 §6.6, the teacher's bento). Pure.
import type { InboxSectionKey } from './types'

/** `queue`: the violet card about the works that wait; their rows are the card `reviews`, «Новые работы» */
export type BentoKey = InboxSectionKey | 'queue' | 'stats' | 'consent' | 'award' | 'firstRun'

/** Without works, the first of these stands beside the numbers: what waits comes before what has been done. */
const BESIDE_STATS: BentoKey[] = ['today', 'confirm', 'proposals', 'students', 'teachers', 'reports', 'firstRun']

// Whole class names, so that Tailwind finds them
const WIDE_FIRST = ['lg:col-span-8', 'lg:col-span-4']
const EVEN = ['lg:col-span-12', 'lg:col-span-6', 'lg:col-span-4']
const ORDER = [
  ...['lg:order-1', 'lg:order-2', 'lg:order-3', 'lg:order-4', 'lg:order-5', 'lg:order-6'],
  ...['lg:order-7', 'lg:order-8', 'lg:order-9', 'lg:order-10', 'lg:order-11', 'lg:order-12'],
]

/** The classes of each card that is there. Every row is full: a card without a neighbour takes the whole width. */
export function bentoPlaces(there: readonly BentoKey[]): Partial<Record<BentoKey, string>> {
  const left = new Set(there)
  const places: Partial<Record<BentoKey, string>> = {}
  let n = 0
  const row = (keys: readonly BentoKey[], wideFirst = false) => {
    const cards = keys.filter((key) => left.delete(key))
    cards.forEach((key, i) => {
      const span = wideFirst && cards.length === 2 ? WIDE_FIRST[i] : EVEN[cards.length - 1]
      places[key] = `${ORDER[n++]} ${span}`
    })
  }
  if (left.has('reviews')) {
    row(['queue', 'today'], true)
    row(['reviews', 'stats'], true)
  } else {
    const first = BESIDE_STATS.find((key) => left.has(key))
    if (first) row([first, 'stats'], true)
  }
  row(['proposals', 'confirm'])
  row(['students', 'teachers', 'reports'])
  row(['consent', 'award'])
  row(['firstRun'])
  row(['stats'])
  return places
}
