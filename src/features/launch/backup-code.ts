// The code under the QR of a coupon, `XXXX-XXXX` (docs/04 §5.3), as people type, paste and read it. Pure: the field in the
// browser and the card on the server. Whether it is a code at all is decided by `parseCouponCode`.
import { latinLetters } from '@/lib/code-letters'

/** A whole code somewhere in a sentence, with any of the dashes that keyboards make of one */
const WHOLE = /(?:^|[^0-9A-Z])([0-9A-Z]{4})[-\u2010-\u2015\u2212]([0-9A-Z]{4})(?![0-9A-Z])/
/** The link of a coupon holds its token, never this code */
const LINK = /:\/\/|\/coupon\//i

/**
 * `7K2F-9QX3`, or as much of it as there is; also for `short_code`, which the database keeps without the dash. O is a zero, I
 * and L are a one, and a U is dropped, because a code has none of the four.
 */
export function formatBackupCode(typed: string): string {
  if (LINK.test(typed)) return ''
  const text = latinLetters(typed)
  const [, start, end] = WHOLE.exec(text) ?? []
  const code = (start ? start + end : text)
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]+|U/g, '')
  return [code.slice(0, 4), code.slice(4, 8)].filter(Boolean).join('-')
}
