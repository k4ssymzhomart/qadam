'use client'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import type { ActionResult } from '@/lib/errors'
import { createClient } from '@/lib/supabase/client'

/** The session of whoever has opened the page. None: signed out, or somebody else has signed in on this device since. */
export async function sessionOf(viewerId: string) {
  const { data, error } = await createClient().auth.getSession()
  return {
    session: data.session?.user.id === viewerId ? data.session : null,
    /** Only a connection could tell */
    unsure: !data.session && isAuthRetryableFetchError(error),
  }
}

async function isGone(viewerId: string): Promise<boolean> {
  try {
    const { session, unsure } = await sessionOf(viewerId)
    return !session && !unsure
  } catch {
    return false // the server knows
  }
}

/**
 * For what saves something in an open form of a work. Somebody may have signed out in another tab, and then every action
 * leads to /login, which clears what is kept on this device: with a save that nobody has pressed, the text would go in the
 * middle of a word. Or the next person has signed in there, and would get the text as a draft (N9). So the browser looks
 * first, and the page stays and says what has happened.
 */
export async function whileSignedIn<T>(
  viewerId: string,
  action: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  return (await isGone(viewerId)) ? { ok: false, error: { key: 'projects.builder.signedOut' } } : action()
}
