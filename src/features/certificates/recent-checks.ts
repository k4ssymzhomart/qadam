// «Последние проверки» of a committee (P7-S2): on this device only. A `qadam:` key goes with signing out and with the next
// person (C15). What the certificate says is not kept: the code stands on the paper, and its page says the rest.
import { locales } from '@/i18n/locales'
import { normalizeCertificateCode } from './code'
import type { CheckedAt, VerifyView } from './staff-types'

const KEY = 'qadam:verify:recent'
const MAX = 10
const STATUSES = ['valid', 'revoked', 'not_found'] as const

export type RecentCheck = {
  /** `QDM-XXXX-XXXX` */
  code: string
  status: (typeof STATUSES)[number]
  checkedAt: CheckedAt
  /** ms, for the order */
  at: number
}

/** null when the check got no answer */
export function checkOf(code: string, view: VerifyView, at: number): RecentCheck | null {
  if (view.status === 'rate_limited' || view.status === 'error') return null
  return { code, status: view.status, checkedAt: view.checkedAt, at }
}

/** What the browser holds, as text: the same text as long as nothing has changed */
export function savedChecks(): string {
  try {
    return window.localStorage.getItem(KEY) ?? '[]'
  } catch {
    return '[]' // storage blocked: only the list is lost
  }
}

/** Another version of the app may have written it, or somebody by hand: what is no check is left out. */
function isCheck(value: unknown): value is RecentCheck {
  if (typeof value !== 'object' || value === null) return false
  const { code, status, checkedAt, at } = value as Partial<RecentCheck>
  return (
    typeof code === 'string' &&
    normalizeCertificateCode(code) === code &&
    STATUSES.some((one) => one === status) &&
    typeof checkedAt?.time === 'string' &&
    locales.every((one) => typeof checkedAt.date?.[one] === 'string') &&
    typeof at === 'number'
  )
}
/** The last one first */
export function parseChecks(saved: string): RecentCheck[] {
  try {
    const list: unknown = JSON.parse(saved)
    return Array.isArray(list) ? list.filter(isCheck) : []
  } catch {
    return []
  }
}

/** One line per code. A page that the browser shows once more («назад») brings the time of its own check, not a new one. */
export function rememberCheck(check: RecentCheck): void {
  const latest = new Map<string, RecentCheck>()
  for (const one of [check, ...parseChecks(savedChecks())])
    if (one.at >= (latest.get(one.code)?.at ?? 0)) latest.set(one.code, one)
  const list = [...latest.values()].sort((a, b) => b.at - a.at).slice(0, MAX)
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // as above
  }
}
