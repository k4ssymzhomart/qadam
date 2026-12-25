'use client'
// One answer for every bell of the page.
import { useSyncExternalStore } from 'react'

let unread = false
let asking: Promise<void> | null = null
const listeners = new Set<() => void>()

async function ask() {
  if (!navigator.onLine) return
  // Loaded here, so that no page waits for the client before its first paint.
  const { createClient } = await import('@/lib/supabase/client')
  const supabase = createClient()
  const { data } = await supabase.auth.getSession()
  if (!data.session) return
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null)
  if (error || count === null || count > 0 === unread) return // no answer: the dot stays as it was
  unread = count > 0
  listeners.forEach((listener) => listener())
}

/** Asks for the count; calls that come while one is on its way share its answer. Never fails. */
export function checkUnread(): Promise<void> {
  asking ??= ask()
    .catch(() => {})
    .finally(() => (asking = null))
  return asking
}

/** After rows were marked read: an answer that is already on its way may still count them. */
export async function recheckUnread(): Promise<void> {
  await asking
  await checkUnread()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useUnread = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => unread,
    () => false,
  )
