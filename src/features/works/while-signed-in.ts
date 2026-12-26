'use client'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import type { ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/client'

async function isSignedOut(): Promise<boolean> {
  try {
    const { data, error } = await createClient().auth.getSession()
    return !data.session && !isAuthRetryableFetchError(error)
  } catch {
    return false // the server knows
  }
}

/**
 * For what saves something in an open form of a work. Somebody may have signed out in another tab, and then every action
 * leads to /login, which clears what is kept on this device: with a save that nobody has pressed, the text would go in the
 * middle of a word. So the browser looks first, and the page stays and says what has happened.
 */
export async function whileSignedIn<T>(action: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  return (await isSignedOut()) ? { ok: false, error: { key: 'projects.builder.signedOut' } } : action()
}
