'use client'
import { useState } from 'react'
import { useMessage } from '@/i18n/use-message'
import type { FormError } from './types'

/**
 * All wrong fields of a refused form. `rules` say what a field expects: the form shows them as hints, and the same
 * sentence is the error, so the rule never disappears when it is needed. A key of its own (a taken address) wins.
 */
export function useFieldErrors<Field extends string>(rules: Partial<Record<Field, string>>) {
  type Texts = Partial<Record<Field, string>>
  const message = useMessage()
  const [errors, setErrors] = useState<Texts>({})
  const [refused, setRefused] = useState<Texts>({})
  return {
    /** Under the fields; a text leaves as soon as its field is edited. */
    errors,
    /** For `ErrorSummary`: stays until the next answer, so the form does not jump while somebody types. */
    refused,
    edited: (field: Field) => setErrors((all) => ({ ...all, [field]: undefined })),
    /** Before a new attempt: `refused` names only what is still wrong, also when no answer comes. */
    retry: () => setRefused(errors),
    /** `onError` of `useAct`. */
    onError: (error: FormError): boolean => {
      const found: Texts = {}
      for (const { key, field, values } of [error, ...(error.more ?? [])])
        if (field)
          found[field as Field] = (key === 'errors.invalid_input' && rules[field as Field]) || message(key, values)
      setErrors(found)
      setRefused(found)
      return error.field !== undefined
    },
  }
}
