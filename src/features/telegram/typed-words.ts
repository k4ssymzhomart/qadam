// What people have typed, on its way into a message of the bot, which never relays messages between users (docs/01 §8.8).
// Telegram makes a link of every address by itself, and after a line break a name reads like our next sentence.
import { hasContacts } from '@/features/teams/message'
import type { ClaimedRow } from './types'

/** Also for the line breaks that JavaScript does not call a space, such as U+0085 */
export const oneLine = (text: string): string => text.replace(/[\s\p{Cc}]+/gu, ' ')

/** All there are, because «А.Каримова» is a name. In other alphabets any two letters after a full stop count: «Node.js» too. */
const CYRILLIC_DOMAINS = 'бг|бел|дети|ею|католик|ком|мкд|мон|москва|онлайн|орг|рус|рф|сайт|срб|укр|қаз'
const LINKED = new RegExp(
  [
    '://',
    `[^\\s.]\\.(?:(?:(?!\\p{Script=Cyrillic})\\p{L}){2}|(?:${CYRILLIC_DOMAINS})(?![\\p{L}\\p{N}-]))`,
    '\\d(?:\\.\\d+){3}', // 185.12.3.4
    '(?<![\\p{L}\\p{N}_/])/[a-z0-9_]', // a tap on «/unlink» sends it to the bot, and the reader is unlinked
  ].join('|'),
  'iu',
)

/** What Telegram makes a link of, and the contacts that an application to a team may not hold either */
export function hasAddress(text: string): boolean {
  // Telegram takes some combining marks out before it looks for links, so an address may hide behind them.
  const plain = text.normalize('NFKC').replace(/[\p{Cf}\p{M}]/gu, '')
  return LINKED.test(plain) || hasContacts(plain)
}

/** The kinds with words of somebody else than the reader that no member of the staff has typed or approved */
const FROM_OTHERS = [
  'teacher.verification_requested',
  'work.submitted',
  'initiative.proposed',
  'team.application_new',
  'team.application_decided',
  'team.recruiting',
  'hackathon.registered',
]
const WORDS = ['name', 'title', 'team', 'role']

export function relaysAddress({ kind, payload }: Pick<ClaimedRow, 'kind' | 'payload'>): boolean {
  if (!FROM_OTHERS.includes(kind)) return false
  return Object.entries(payload ?? {}).some(
    ([key, value]) => WORDS.includes(key) && typeof value === 'string' && hasAddress(value),
  )
}
