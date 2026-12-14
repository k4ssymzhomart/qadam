// Pseudo-locale for overflow checks (P1 §5.6 item 8, docs/02 §8.3 rule 5): every string grows by 30 %.
// The padding goes at the very end, i.e. after an ICU message's final `}`, so the syntax stays valid.
import type { MessageTree } from './merge'

export const pseudoString = (s: string): string => s + 'Ә'.repeat(Math.ceil(0.3 * s.length))

export function pseudo(tree: MessageTree): MessageTree {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [key, typeof value === 'string' ? pseudoString(value) : pseudo(value)]),
  )
}
