'use client'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { missingIn, typedIn, wrongIn } from '../go-fields'
import type { LaunchField, LaunchFormState, LaunchFormValues } from '../types'
import { usePostForm } from './use-post-form'

/** `startLaunchGoogle` or `completeLaunchProfile`, bound to the campaign by the page (see `usePostForm`) */
export type LaunchFormAction = (previous: LaunchFormState | null, form: FormData) => Promise<LaunchFormState>

type Options = {
  /** New with every page the server makes */
  made: string
  /** What stands in the fields at first */
  prefill: LaunchFormValues
  /** Right before the form goes */
  onSend?: () => void
}

const lost = (form: FormData): LaunchFormState => ({ values: typedIn(form), retry: true })

/**
 * The form of `/go`, for a guest and as «Последний шаг»: `<form {...form}>` around `LaunchFields {...fields}`. What is not
 * filled in is said at once, the server asks again. A field that is put right is no longer wrong.
 */
export function useLaunchForm(action: LaunchFormAction, { made, prefill, onSend }: Options) {
  const ref = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(ref)
  const { formAction, answer, sending, send } = usePostForm<LaunchFormState>(action, { made, lost })
  // Sent without scripts, the page has come back with what was typed and with what is wrong
  const [values] = useState(answer?.values ?? prefill)
  const [wrong, setWrong] = useState<LaunchField[]>(() => wrongIn(answer?.error))

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (sending) return
    const form = new FormData(event.currentTarget)
    const missing = missingIn(typedIn(form))
    setWrong(missing)
    arm()
    if (missing.length > 0) return
    onSend?.()
    const next = await send(form)
    if (next) setWrong(wrongIn(next.error))
  }
  const onChange = (event: ChangeEvent<HTMLFormElement>) => {
    disarm()
    const missing = missingIn(typedIn(new FormData(event.currentTarget)))
    setWrong((before) => before.filter((field) => field !== event.target.name || missing.includes(field)))
  }

  return {
    form: { ref, action: formAction, noValidate: true, onSubmit, onChange },
    fields: { values, wrong },
    sending,
    /** The last answer; what it says of the form is old as soon as the form is sent again */
    answer: sending ? null : answer,
  }
}
