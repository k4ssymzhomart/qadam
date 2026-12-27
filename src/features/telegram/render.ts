// What one message says (P7 §5.7): a single notification, or several of one person in one text. Nothing is sent here.
import 'server-only'
import { brand } from '@/config/brand'
import { renderNotification } from '@/features/notifications/kinds'
import type { Translators } from '@/features/notifications/translators'
import { appLink, clip, type Button } from './send'
import { oneLine, relaysAddress } from './typed-words'
import type { ClaimedRow } from './types'

/** Their own message always: a photo, and news that nobody may overlook between others */
const ALONE = ['coupon.issued', 'report.new']
const LINES = 5
const LINE_MAX = 600

export type MessageRow = Pick<ClaimedRow, 'kind' | 'payload' | 'link'>
export type Letter = { userId: string; chatId: number; locale: string; rows: ClaimedRow[] }

/** Per person: `coupon.issued` and `report.new` alone, everything else of this batch in one message. */
export function groupForSending(rows: ClaimedRow[]): Letter[] {
  const letters: Letter[] = []
  const open = new Map<string, Letter>()
  for (const row of rows) {
    const letter: Letter = { userId: row.user_id, chatId: row.chat_id, locale: row.locale, rows: [row] }
    const together = open.get(row.user_id)
    if (ALONE.includes(row.kind)) letters.push(letter)
    else if (together) together.rows.push(row)
    else {
      letters.push(letter)
      open.set(row.user_id, letter)
    }
  }
  return letters
}

const reported = new Set<string>()
/**
 * The sentence for one row, always one line. The title stands alone when the payload lacks something, which is logged once for
 * each kind, and when it would pass on an address that somebody else has typed.
 */
export function rowText({ kind, payload }: Pick<MessageRow, 'kind' | 'payload'>, words: Translators): string {
  const relays = relaysAddress({ kind, payload })
  const { title, body } = renderNotification(kind, relays ? null : payload, words.notifications, words.format, {
    channel: 'telegram',
    telegram: words.telegram,
  })
  if (!body && !relays && !reported.has(kind)) {
    reported.add(kind)
    console.warn({ scope: 'telegram.render', missing: kind })
  }
  return oneLine(body || title)
}

/** The text and the button for one row or for several */
export function messageFor(rows: MessageRow[], words: Translators): { text: string; button: Button } {
  const { telegram } = words
  const [first] = rows
  if (first && rows.length === 1)
    return { text: rowText(first, words), button: { text: telegram('open'), url: appLink(first.link, first.kind) } }
  const lines = rows.slice(0, LINES).map((row) => `• ${clip(rowText(row, words), LINE_MAX)}`)
  return {
    text: [
      telegram('merged.title', { n: rows.length, brand: brand.name }),
      ...lines,
      ...(rows.length > LINES ? [telegram('merged.more', { n: rows.length - LINES })] : []),
    ].join('\n'),
    button: { text: telegram('open'), url: appLink('/notifications', 'merged') },
  }
}
