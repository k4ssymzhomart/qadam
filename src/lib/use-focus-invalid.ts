'use client'
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'

/**
 * After a refused submit the focus goes to the first invalid field, which also brings it out from under a sticky bar
 * (docs/02 §9); a message that belongs to no field is scrolled into view. Call `arm` on every submit and `disarm` when
 * the person edits something, so that an error never takes the focus from somebody who is typing.
 */
export function useFocusInvalid<T extends HTMLElement>(ref: RefObject<T | null>) {
  const armed = useRef(false)
  const shown = useRef<Element | null>(null)

  const check = useCallback(() => {
    if (!armed.current || !ref.current) return
    const field = ref.current.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')
    if (field) {
      if (field === shown.current) return
      shown.current = field // still armed: an old error may show until the server names another field
      field.focus({ preventScroll: true })
      field.scrollIntoView?.({ block: 'center' })
      return
    }
    const alert = ref.current.querySelector('[role="alert"]')
    if (alert && alert !== shown.current) alert.scrollIntoView?.({ block: 'center' })
    shown.current = alert
  }, [ref])

  // After every render: the error arrives with the render that follows the submit, or later with the server's answer
  useEffect(check)

  return useMemo(
    () => ({
      arm: () => {
        armed.current = true
        shown.current = null
        requestAnimationFrame(check) // the same error twice renders nothing
      },
      disarm: () => {
        armed.current = false
      },
    }),
    [check],
  )
}
