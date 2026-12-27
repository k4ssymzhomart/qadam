// src/lib/supabase/proxy.ts — docs/03 §5.12 (official code + Qadam's public prefixes, '/dev' included: P1 §0.5 item 7).
// Session refresh and the signed-out redirect only; layouts, Server Actions, Route Handlers and RLS authorise.
import { createServerClient, serializeCookieHeader } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { readClaims } from '@/lib/auth/claims'
import { PAGE_HEADER } from '@/lib/auth/routes'
import { authFetch } from './auth-fetch'

const PUBLIC = ['/', '/explore', '/verify', '/go', '/coupon', '/login', '/signup', '/auth', '/privacy', '/terms', '/offline', '/dev', '/api']
const isPublic = (p: string) => PUBLIC.some((x) => p === x || (x !== '/' && p.startsWith(x + '/')))

// docs/03 §18.9: /me and /coupon responses never leak a referrer, redirects included.
const isPrivatePath = (p: string) => p === '/me' || p.startsWith('/me/') || p.startsWith('/coupon/')

/**
 * A Server Action posts to the page it was pressed on and cannot read a redirect from here: the page would only say
 * «try again». Such a request goes through, and the action itself sends a signed-out person to /login (viewer.ts).
 */
const isServerAction = (request: NextRequest) => request.method === 'POST' && request.headers.has('next-action')

/**
 * Next takes a cookie from `response.cookies` for one that the action has set, and renders the page again. The page of a
 * student notes every rendering as a look (P5 §8), so a star after an hour's break would be a second one. The actions of that
 * page set no cookie themselves: elsewhere theirs would replace a plain header.
 */
const isActionOnStudent = (request: NextRequest) =>
  isServerAction(request) && request.nextUrl.pathname.startsWith('/committee/students/')

export async function updateSession(request: NextRequest) {
  request.headers.set(PAGE_HEADER, request.nextUrl.pathname) // always ours, never the browser's
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { fetch: authFetch },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          const plain = isActionOnStudent(request)
          for (const { name, value, options } of cookiesToSet)
            if (plain) response.headers.append('Set-Cookie', serializeCookieHeader(name, value, options))
            else response.cookies.set(name, value, options)
          Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v)) // Cache-Control: private, no-store …
        },
      },
    },
  )
  // No code between createServerClient and getClaims() (random sign-outs otherwise).
  const claims = await readClaims(supabase)
  // `undefined`: Auth did not answer. Such a request goes on too: its page asks once more, and fails instead of signing out.
  if (claims === null && !isPublic(request.nextUrl.pathname) && !isServerAction(request)) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search)
    const redirect = NextResponse.redirect(url)
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c)) // keep refreshed cookies
    // A browser that keeps it follows it again on «back» after the sign-in, and /login leads back here: in circles
    redirect.headers.set('Cache-Control', 'private, no-store')
    if (isPrivatePath(request.nextUrl.pathname)) redirect.headers.set('Referrer-Policy', 'no-referrer')
    return redirect
  }
  return response // unchanged (official guidance)
}
