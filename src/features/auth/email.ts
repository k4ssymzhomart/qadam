// Email display and typo hints (P2-S4, docs/02 §7.2 «gmial.com»).

/** `a•••@gmail.com`: enough to recognise, not enough to read over a shoulder. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  return at < 1 ? '•••' : `${email.charAt(0)}•••${email.slice(at)}`
}

const COMMON = ['gmail.com', 'mail.ru', 'yandex.ru', 'yandex.kz', 'icloud.com', 'outlook.com', 'hotmail.com']
/** Mail anyone can open. Some are one letter away from a common one, so a typo hint never "corrects" them. */
const publicMailDomains = new Set([
  ...COMMON,
  ...`
  bk.ru inbox.ru list.ru internet.ru xmail.ru mail.ua vk.com
  ya.ru yandex.com yandex.by narod.ru
  rambler.ru lenta.ru autorambler.ru myrambler.ru ro.ru rambler.ua
  mail.kz topmail.kz mail.kg pochta.ru qip.ru sibnet.ru nm.ru tut.by ukr.net i.ua meta.ua inbox.lv
  googlemail.com me.com mac.com live.com msn.com yahoo.com ymail.com rocketmail.com myyahoo.com aol.com aim.com
  proton.me protonmail.com protonmail.ch pm.me tuta.com tuta.io tutanota.com tutanota.de tutamail.com keemail.me
  gmx.com gmx.net gmx.de web.de mail.com email.com zoho.com zohomail.com hey.com fastmail.com fastmail.fm
  hushmail.com mailfence.com inbox.com disroot.org riseup.net qq.com foxmail.com 163.com 126.com naver.com daum.net
  seznam.cz wp.pl o2.pl libero.it laposte.net t-online.de
  `
    .trim()
    .split(/\s+/),
])
/** The same providers in other countries: yahoo.co.uk, hotmail.fr, outlook.kz. */
const REGIONAL =
  /^(aol|gmx|hotmail|live|outlook|rocketmail|yahoo|yandex|ymail|zoho)\.((com?\.)?[a-z]{2}|com|net|org|info)$/

/** A school can never register such a domain as its own: everyone with an address there would count as confirmed.
 * Typo hints use the list alone, because hotmail.co is more likely a slip than an address. */
export const isPublicMailDomain = (domain: string): boolean => publicMailDomains.has(domain) || REGIONAL.test(domain)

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
