// Email display and typo hints (P2-S4, docs/02 §7.2 «gmial.com»).

/** `a•••@gmail.com`: enough to recognise, not enough to read over a shoulder. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  return at < 1 ? '•••' : `${email.charAt(0)}•••${email.slice(at)}`
}

const COMMON = ['gmail.com', 'mail.ru', 'yandex.ru', 'yandex.kz', 'icloud.com', 'outlook.com', 'hotmail.com']
/** Mail anyone can open. Some are one letter away from a common one, so a typo hint never "corrects" them; and a
 * school can never register one as its own domain. */
export const publicMailDomains = new Set([
  ...COMMON,
  'mail.com',
  'mail.kz',
  'gmx.com',
  'ymail.com',
  'email.com',
  'yandex.by',
  'yandex.com',
])

/** One insertion, deletion, substitution or swap of two neighbours. */
function oneTypoApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const [x, y] = [a.slice(i), b.slice(i)]
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  )
}

/** The address with its likely domain, or null. A hint only: the form still accepts what was typed. */
export function suggestEmail(email: string): string | null {
  const at = email.lastIndexOf('@')
  const domain = email.slice(at + 1).toLowerCase()
  if (at < 1 || !domain || publicMailDomains.has(domain)) return null
  const match = domain === 'gmail.ru' ? 'gmail.com' : COMMON.find((d) => oneTypoApart(domain, d))
  return match ? `${email.slice(0, at)}@${match}` : null
}
