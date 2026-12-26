// The few words sent with an application (P4-S10). Students who do not know each other read them, so they hold no phone, no
// address and no link: people meet in the team, not in private chats (N9). This finds what is written plainly; a number in
// words is for the button «Пожаловаться». Pure: browser and server.
import { z } from 'zod'
import { APPLICATION_MESSAGE_MAX } from '@/config/limits'
import { addErrors, errorsOf } from '@/features/works/field-errors'
import { tidyText } from '@/features/works/text'

const LINK = /https?:\/\/|\bwww\.[\p{L}\p{N}]/iu
/** Telegram, also with a space or a comma in it; «Қай топ: Т, ме?» is a question. */
const MESSENGER = /(?<![\p{L}\p{N}’'])[tт](?:\s?\.(?:me|ме)(?!\p{L})|[\s.,\\]{1,3}(?:me|ме)\s?[/\\])/iu
/** An email and a nick */
const NICK = /@[\p{L}\p{N}_]/u

const list = (words: string) => new Set(words.split(' '))
const SITES = list('com net org edu gov kz ru su ua uz kg io gg ee ly app dev xyz tv info online site рф қаз ком ру кз')
/** Words too, when somebody forgets the space after a full stop: a site only with a path, «t.me/aru» */
const SITES_WITH_PATH = list(
  'me be to co us in it is am at by so my pro link page club store shop live chat team bio ai la im cc ws ме',
)
/** Names of things students work with */
const TOOLS = list('asp.net vb.net ado.net ml.net paint.net socket.io draw.io')

/** «aru.github.io», «node.js», «физику.Пишу»: words joined by full stops, and whether a path follows */
const DOTTED = /([\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)(\/\S)?/gu
function isSite(run: string, hasPath: boolean): boolean {
  // «robotics.By the way» is a new sentence, «INSTA.COM» is not.
  const parts = (run === run.toUpperCase() ? run.toLowerCase() : run).split('.')
  return parts.some(
    (part, i) =>
      i > 0 &&
      !TOOLS.has(`${parts[i - 1]}.${part}`.toLowerCase()) &&
      (SITES.has(part) || (hasPath && i === parts.length - 1 && SITES_WITH_PATH.has(part))),
  )
}

// Numbers are told by how people group them: «7.5 7.0 8.0 7.5 7.0» has ten digits as well, and they are marks.
const GAP = '[\\s().,/*_–—-]{0,4}'
const TAIL = `(?:\\d{3}${GAP}\\d\\d${GAP}\\d\\d|\\d\\d${GAP}\\d\\d${GAP}\\d{3})`
const PHONES = [
  // 8 (701) 000-00-00, +7 701 …, 701 …, and with a code of four digits: 8 (7172) 00-00-00
  `(?:^|\\D)(?:(?:\\+?7|8)${GAP})?(?:[79]\\d\\d${GAP}${TAIL}|7\\d{3}${GAP}\\d\\d${GAP}\\d\\d${GAP}\\d\\d)(?!\\d)`,
  // Other countries, with their plus; «C++11 2025-2026» is none of them.
  `(?:^|[^+\\p{L}\\p{N}])\\+\\d(?:${GAP}\\d){8,14}(?!\\d)`,
  // Written together, an IIN or a card too; «3.1415926535» is not
  `(?:^|[^\\d.,])\\d{10,}`,
].map((pattern) => new RegExp(pattern, 'u'))
/** Eleven digits with the code of a mobile operator, whatever the grouping: «870 123 45678» */
const MOBILE = new RegExp(
  `(?:^|\\D)((?:\\+?7|8)${GAP}7${GAP}(?:0${GAP}[0-25-8]|4${GAP}7|7${GAP}[15-8])(?:${GAP}\\d){7})(?!\\d)`,
  'gu',
)
/** Marks look like that too, «8 7 0 5 …»: a number has a group of three, or is told digit by digit. */
const isTold = (number: string) => /\d{3}/.test(number) || /^\+?\d( \d){10}$/.test(number)

/** The time grows with the square of the length: ask only about texts that are not too long. */
export function hasContacts(text: string): boolean {
  const plain = text.normalize('NFKC').replace(/\p{Cf}/gu, '')
  return (
    LINK.test(plain) ||
    NICK.test(plain) ||
    MESSENGER.test(plain) ||
    [...plain.matchAll(MOBILE)].some(([, number]) => isTold(number!)) ||
    [...plain.matchAll(DOTTED)].some(([, run, path]) => isSite(run!, path !== undefined)) ||
    PHONES.some((phone) => phone.test(plain))
  )
}

/** null for an empty message: it is optional */
export const applicationMessageSchema = z
  .string()
  .transform((text) => tidyText(text) || null)
  .superRefine((text, ctx) =>
    addErrors(
      ctx,
      errorsOf({
        '':
          text !== null &&
          (text.length > APPLICATION_MESSAGE_MAX ? 'teams.messageTooLong' : hasContacts(text) && 'teams.noContacts'),
      }),
    ),
  )
