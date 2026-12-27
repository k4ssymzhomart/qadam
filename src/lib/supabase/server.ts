// src/lib/supabase/server.ts — Server Components, Server Actions, Route Handlers (docs/03 §5.2, official example)
import { createServerClient } from '@supabase/ssr'
import { createClient as createPlainClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { authFetch } from './auth-fetch'
import type { Database } from './types'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { fetch: authFetch },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            /* called from a Server Component: the proxy refreshes sessions */
          }
        },
      },
    },
  )
}

/**
 * For requests that only send a letter. It sets no cookies: the PKCE verifier of the client above is kept or deleted
 * depending on Auth's answer, which would tell who has an account. Our letters carry a `token_hash`, so none is needed.
 */
export const createLetterClient = () =>
  createPlainClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )
