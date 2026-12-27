// Input of `./go-actions` (docs/04 §4.4). `/go` works without scripts, and its islands do not load this file: what they ask
// before they send the form is in ./go-fields.
import { z } from 'zod'
import { tidyLine } from '@/features/works/text'
import type { AppError } from '@/lib/errors'
import { CAMPAIGN_SLUG } from './config'

const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '')

/** The address of a campaign, from the URL or from an action's first argument */
export const launchSlug = z.string().regex(CAMPAIGN_SLUG)

/** docs/04 §4.4; `launchProfileForm` reads it from the FormData */
export const LaunchProfileInput = z.object({
  first_name: z.string().trim().min(1).max(60),
  last_name: z.string().trim().min(1).max(60),
  grade: z.coerce.number().int().min(5).max(11),
  accept_terms: z.literal(true),
})

/** What the browser sends, also before its scripts have loaded: a ticked box is `on`, a missing one is nothing at all */
export const launchProfileForm = (form: FormData) => ({
  first_name: tidyLine(text(form.get('first_name'))),
  last_name: tidyLine(text(form.get('last_name'))),
  grade: text(form.get('grade')),
  accept_terms: form.get('accept_terms') === 'on',
})

/** The answer to a form with mistakes: the topmost field, the other ones in `more`, as `formError` gives them */
export function launchProfileError(error: z.ZodError): AppError & { more?: AppError[] } {
  const [first, ...more] = error.issues.map(({ path: [field] }) => ({
    key: field === 'accept_terms' ? 'launch.profile.errConsent' : 'launch.profile.errRequired',
    field: String(field),
  }))
  return { ...first!, ...(more.length > 0 && { more }) }
}
