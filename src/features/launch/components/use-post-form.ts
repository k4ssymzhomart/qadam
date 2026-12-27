'use client'
import { unstable_isUnrecognizedActionError, unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useState } from 'react'
import { SLOW_NETWORK_AFTER_MS } from '../config'

/** A redirect: the router goes there by itself. */
function isNavigation(error: unknown): boolean {
  try {
    unstable_rethrow(error)
    return false
  } catch {
    return true
  }
}

type Options<Answer> = {
  /** New with every page the server makes, e.g. its time */
  made: string
  /** The answer when none has come */
  lost: (form: FormData) => Answer
}

/**
 * A form on the way to a coupon (docs/04 §3.7). Before the scripts are there the browser posts it by itself and the page
 * comes back with the answer in it: `<form action={formAction}>`. With them `send` asks for the answer in place, and a
 * connection that breaks is an answer too; React would show the error page.
 *
 * `action` is bound (`.bind(null, slug)`) by a parent, never in the component that calls this. The server renders the answer
 * into the page only when the bound arguments are there, and until then it begins that component again: bound in there, they
 * would be new each time and the page would never come.
 */
export function usePostForm<Answer>(
  action: (previous: Answer | null, form: FormData) => Promise<Answer>,
  { made, lost }: Options<Answer>,
) {
  const [posted, formAction] = useActionState<Answer | null, FormData>(action, null as Awaited<Answer | null>)
  const [answer, setAnswer] = useState<Answer | null>(posted)
  // A redirect ends the wait as well: this page goes away, or the server makes it anew (`?auth_error=google`).
  const [sentFrom, setSentFrom] = useState<string | null>(null)
  const sending = sentFrom === made

  useEffect(() => {
    // Back from Google, and the browser has kept the page as it was left
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) setSentFrom(null)
    }
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  /** `undefined`: a second tap, or the page is on its way to another one */
  const send = async (form: FormData): Promise<Answer | undefined> => {
    if (sending) return
    setSentFrom(made)
    let next: Answer
    try {
      next = await action(answer, form)
    } catch (error) {
      if (isNavigation(error)) return
      if (unstable_isUnrecognizedActionError(error)) return void window.location.reload() // a newer version of the app
      next = lost(form)
    }
    setAnswer(next)
    setSentFrom(null)
    return next
  }

  return { formAction, answer, sending, send }
}

/** `true` when somebody has been waiting so long that they need a word (docs/04 §3.7). */
export function useSlow(waiting: boolean): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setSlow(true), SLOW_NETWORK_AFTER_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [waiting])
  return slow
}
