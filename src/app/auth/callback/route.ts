// Google returns here (docs/03 §5.3, P2 §5.5). Launch students stay on their campaign page; everyone else who fails
// goes to /login, which turns the code into copy through authError().
import { NextResponse, type NextRequest } from 'next/server'
import { syncLocaleCookie } from '@/features/auth/locale'
import {
  completePendingLaunchProfile,
  dropPendingLaunchProfile,
  pendingLaunchPath,
} from '@/features/launch/complete-profile'
import { safeNext } from '@/lib/auth/routes'
import { isOtherBrowser } from '@/lib/errors'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  // From the start page nobody knows any more where to: then the form of a launch does, for as long as it is kept
  const next = safeNext(searchParams.get('next') ?? (await pendingLaunchPath()))
  const launch = next.startsWith('/go/')

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      if (launch) await completePendingLaunchProfile(supabase, next) // never throws
      await syncLocaleCookie(supabase)
      const host = request.headers.get('x-forwarded-host')
      const base = process.env.NODE_ENV !== 'development' && host ? `https://${host}` : origin
      return NextResponse.redirect(`${base}${next}`)
    }
    await dropPendingLaunchProfile()
    if (launch)
      return NextResponse.redirect(
        `${origin}${next}?auth_error=${isOtherBrowser(error.code) ? 'other_browser' : 'google'}`,
      )
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(error.code ?? 'auth_callback')}`)
  }

  await dropPendingLaunchProfile()
  if (launch) return NextResponse.redirect(`${origin}${next}?auth_error=google`)
  const cancelled = searchParams.get('error') === 'access_denied'
  return NextResponse.redirect(`${origin}/login?error=${cancelled ? 'access_denied' : 'auth_callback'}`)
}
