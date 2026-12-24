// The link in our emails (docs/03 §5.5): a token_hash works in any browser, unlike the default PKCE link.
import type { EmailOtpType } from '@supabase/supabase-js'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { settleAfterLink } from '@/features/auth/first-password'
import { safeNext } from '@/lib/auth/routes'
import { createClient } from '@/lib/supabase/server'

const TYPES: readonly string[] = [
  'email',
  'recovery',
  'signup',
  'magiclink',
  'invite',
  'email_change',
] satisfies EmailOtpType[]

/** The template passes the full RedirectTo URL: keep its path only when it is ours. */
function ownPath(next: string | null, origin: string): string {
  const target = URL.parse(next ?? '/', origin)
  return target?.origin === origin ? safeNext(`${target.pathname}${target.search}${target.hash}`) : '/'
}

/** Mail scanners look with HEAD first, and Next would run GET for it: the link works only once. */
export const HEAD = () => new Response()

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  if (token_hash && type && TYPES.includes(type)) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash })
    if (!error) {
      if (data.user && type !== 'email_change') await settleAfterLink(supabase, data.user)
      redirect(ownPath(searchParams.get('next'), origin))
    }
  }
  redirect('/login?error=confirm_link')
}
