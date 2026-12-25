// docs/04 §5.3: what a coupon scan or a typed backup code holds. Used by the scanner (P3) and the coupon flow (P6).
const URL_TOKEN = /\/coupon\/([A-Za-z0-9_-]{22})(?:[/?#]|$)/
const TOKEN = /^[A-Za-z0-9_-]{22}$/
const SHORT = /^[0-9A-HJKMNP-TV-Z]{8}$/
export type ParsedCode = { kind: 'token'; value: string } | { kind: 'short'; value: string }

export function parseCouponCode(raw: string): ParsedCode | null {
  const s = raw.trim().slice(0, 512)
  const m = s.match(URL_TOKEN)
  if (m) return { kind: 'token', value: m[1]! }
  if (TOKEN.test(s)) return { kind: 'token', value: s }
  const short = s.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return SHORT.test(short) ? { kind: 'short', value: short } : null
}
export const isRegistrationQr = (raw: string) => /\/go\/[a-z0-9-]{2,40}(?:[/?#]|$)/.test(raw)
