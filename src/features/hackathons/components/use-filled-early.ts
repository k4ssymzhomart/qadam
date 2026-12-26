'use client'
import { useEffect, useEffectEvent, useState, useSyncExternalStore, type RefObject } from 'react'

const never = () => () => {}
const TEXTS = 'textarea, input:not([type="radio"], [type="checkbox"], [type="number"])'

/**
 * On a slow line a form can be filled in long before React runs, and until then it is only in the DOM. Texts and dates go
 * to `onText` as soon as the page is alive. Choices are read during the render that takes the page over (after it the
 * boxes show what the state says) and tapped once more. A `Stepper` looks after its number itself.
 */
export function useFilledEarly(form: RefObject<HTMLFormElement | null>, id: string, onText: (field: Filled) => void) {
  const hydrating = useSyncExternalStore(
    never,
    () => false,
    () => true,
  )
  const [chosen] = useState(() => {
    if (!hydrating || typeof document === 'undefined') return []
    const choices = document.getElementById(id)?.querySelectorAll<HTMLInputElement>('[type="radio"]') ?? []
    return [...choices]
      .filter((choice) => choice.checked && !choice.defaultChecked)
      .map((choice) => () => {
        choice.checked = false // or the tap would change nothing, and React would not hear of it
        choice.click()
      })
  })
  const adopt = useEffectEvent(() => {
    for (const field of form.current?.querySelectorAll<Filled>(TEXTS) ?? [])
      if (field.value !== field.defaultValue) onText(field)
    for (const tapAgain of chosen) tapAgain()
  })
  useEffect(() => adopt(), [])
}
export type Filled = HTMLInputElement | HTMLTextAreaElement
