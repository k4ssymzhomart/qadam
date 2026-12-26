// What is wrong in a form, as message keys. The forms of works, teams, hackathons and reports show it under the fields
// before they ask the server, and an action answers with the same words when somebody gets past them.
import type { z } from 'zod'
import type { AppError } from '@/lib/errors'

export type FieldError = { key: string; values?: Record<string, string> }
/** By field; a field inside a list reads `roles.0.title` */
export type FieldErrors<Field extends string = string> = Partial<Record<Field, FieldError>>

/** Only the fields with a mistake, in the order they are given. A mistake without values is just its key. */
export function errorsOf<Field extends string>(found: Record<Field, FieldError | string | false>): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {}
  for (const [field, error] of Object.entries(found) as [Field, FieldError | string | false][])
    if (error) errors[field] = typeof error === 'string' ? { key: error } : error
  return errors
}

/** Hands the result of a check to zod; the field '' is the value itself. `params` carries the key, as in volunteer. */
export function addErrors(ctx: { addIssue: (issue: z.core.$ZodRawIssue) => void }, errors: FieldErrors) {
  for (const [field, error] of Object.entries(errors))
    if (error)
      ctx.addIssue({
        code: 'custom',
        path: field ? field.split('.') : [],
        message: error.key,
        params: error,
        input: undefined,
      })
}

/** The first mistake of every field. Our own forms cannot make one that has no words: it reads «errors.invalid_input». */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {}
  for (const issue of error.issues) {
    const own = issue.code === 'custom' ? (issue.params as FieldError | undefined) : undefined
    errors[issue.path.join('.')] ??= own?.key ? own : { key: 'errors.invalid_input' }
  }
  return errors
}

/** The answer of an action to a wrong form: the topmost field, and the other ones in `more`. */
export function formError(error: z.ZodError): AppError & { more?: AppError[] } {
  const [first, ...more] = Object.entries(fieldErrors(error)).map(([field, e]) => ({ ...e!, ...(field && { field }) }))
  return { ...first!, ...(more.length > 0 && { more }) }
}
