// docs/03 §4.2 — server-only. VERCEL_ENV, VERCEL_BRANCH_URL and VERCEL_URL are Vercel system environment variables
// (host names without the protocol). QR codes, email and Telegram links use this; OAuth redirects never do.
import 'server-only'

export function getSiteUrl(): string {
  if (process.env.VERCEL_ENV === 'preview') return `https://${process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL}`
  return process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
}
