'use client'
import { useFieldErrors } from '@/features/admin/use-field-errors'
import type { FieldErrors } from '../field-errors'
import { FIELD_ID, type WorkField } from './work-fields'

const ORDER = Object.keys(FIELD_ID) as WorkField[]
type Texts = Partial<Record<WorkField, string>>

/** For `ErrorSummary`, in the order of the form */
export const errorList = (texts: Texts) =>
  ORDER.flatMap((field) => {
    const message = texts[field]
    return message ? [{ fieldId: FIELD_ID[field], message }] : []
  })
export const fieldOf = (id: string): WorkField | undefined => ORDER.find((field) => FIELD_ID[field] === id)

/** What is wrong in a work, whether the page has found it or the server */
export function useWorkErrors() {
  const { onError, ...state } = useFieldErrors<WorkField>({})
  return {
    ...state,
    /** `onError` of `useAct` */
    onError,
    /** Takes the answer of a check. True when something is wrong. */
    show(found: FieldErrors): boolean {
      const [first, ...more] = ORDER.flatMap((field) => {
        const error = found[field]
        return error ? [{ ...error, field }] : []
      })
      if (first) onError({ ...first, more })
      else ORDER.forEach(state.edited) // what an earlier check has found
      return first !== undefined
    },
  }
}
