// The form of `/go` as the browser reads it. Safe in the browser and without zod: three hundred phones load the page in the
// same minute (docs/04 §3.7). The server looks at the same form again with `LaunchProfileInput` (./go-schemas).
import type { LaunchField, LaunchFormState, LaunchFormValues } from './types'

/** What the pilot school teaches at Qadam (docs/04 §4.4) */
export const GRADES = [5, 6, 7, 8, 9, 10, 11] as const

const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '')

/** As it was typed: a ticked box is `on`, one that is not ticked is nothing at all */
export const typedIn = (form: FormData): LaunchFormValues => ({
  first_name: text(form.get('first_name')),
  last_name: text(form.get('last_name')),
  grade: text(form.get('grade')),
  accept_terms: form.get('accept_terms') === 'on',
})

/** What is not filled in, from top to bottom. Said before the form is sent: on a crowded network an answer takes seconds. */
export function missingIn(values: LaunchFormValues): LaunchField[] {
  const missing: LaunchField[] = []
  if (!values.first_name.trim()) missing.push('first_name')
  if (!values.last_name.trim()) missing.push('last_name')
  if (!values.grade) missing.push('grade')
  if (!values.accept_terms) missing.push('accept_terms')
  return missing
}

/** The fields that an answer of the server refuses */
export const wrongIn = (error: LaunchFormState['error']): LaunchField[] =>
  error ? [error, ...(error.more ?? [])].map(({ field }) => field as LaunchField) : []
