/**
 * Two columns of `StatTile`s on a phone, one when the text is very large. The numbers of a row stand on one line,
 * however long a label is. In a `@container` too narrow for the longest words these are divided with a hyphen.
 */
export const STAT_GRID =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] items-start gap-6 [hyphenate-limit-chars:12] @max-[19rem]:hyphens-auto'
