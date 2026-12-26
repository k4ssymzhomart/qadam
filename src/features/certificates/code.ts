// The code of a certificate, `QDM-XXXX-XXXX`, as people type and paste it. Pure: the field in the browser and the action on
// the server.
import { latinLetters } from '@/lib/code-letters'

const PREFIX = 'QDM'
/** The 32 characters of a code (Crockford): no I, L, O and U */
const CODE = /^(?:QDM)?([0-9A-HJKMNP-TV-Z]{4})([0-9A-HJKMNP-TV-Z]{4})$/
/** A whole code somewhere in a link or a sentence */
const WHOLE = /QDM[^0-9A-Z]{0,3}([0-9A-Z]{4})[^0-9A-Z]{0,3}([0-9A-Z]{4})(?!-?[0-9A-Z])/
/** The prefix with something after it that is no part of a code */
const PREFIXED = /^[^0-9A-Z]*QDM[^0-9A-Z]+/
/** In the field the prefix stands by itself: one that is half deleted, or has something in front of it, is still there. */
const FIXED = /^[^0-9A-Z]*(?:QDM|Q?D?M?[^0-9A-Z]+)|^[^]*?QDM[^0-9A-Z]+/
/** Nobody pastes more than a long link. */
const PASTE_MAX = 512

const textOf = (typed: string) => latinLetters(typed.slice(0, PASTE_MAX))
const lettersOf = (text: string) => text.replace(/[^0-9A-Z]+/g, '')
/** What stands after the prefix. O is a zero, I and L are a one, because a code has none of the three. */
function bodyOf(text: string, prefix: RegExp): string {
  const whole = WHOLE.exec(text)
  return lettersOf(whole ? whole[1]! + whole[2]! : text.replace(prefix, ''))
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
}

/**
 * `QDM-XXXX-XXXX`, or null when this is no code. It reads what `private.normalize_certificate_code` reads, and also a link
 * and the Cyrillic letters that look Latin. A code that is typed only half is none, although `QDM-7F3K-9` has eight letters
 * and digits as well.
 */
export function normalizeCertificateCode(typed: string): string | null {
  const [, start, end] = CODE.exec(bodyOf(textOf(typed), PREFIXED)) ?? []
  return start ? `${PREFIX}-${start}-${end}` : null
}

/** What the field shows for what is typed or pasted so far: the prefix and the dashes come by themselves. */
export function formatCertificateCode(typed: string): string {
  const text = textOf(typed)
  const chars = lettersOf(text)
  // The prefix itself, half typed or being deleted, stays as it is.
  if (PREFIX.startsWith(chars)) return chars === PREFIX && /[^0-9A-Z]$/.test(text) ? `${PREFIX}-` : chars
  const body = bodyOf(text, FIXED).replace(/U/g, '')
  return [PREFIX, body.slice(0, 4), body.slice(4, 8)].filter(Boolean).join('-')
}
