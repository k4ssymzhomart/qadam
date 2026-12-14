// src/lib/supabase/admin.ts — secret key, only for the server-only modules listed in docs/03 §1.3.
import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { Database } from './types'

export const createAdminClient = () =>
  createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
