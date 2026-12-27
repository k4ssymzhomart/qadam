// src/lib/supabase/client.ts — browser (docs/03 §5.2): uploads, scanner RPCs, polling, browser-only auth calls.
import { createBrowserClient } from '@supabase/ssr'
import { authFetch } from './auth-fetch'
import type { Database } from './types'

export const createClient = () =>
  createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { global: { fetch: authFetch } },
  )
