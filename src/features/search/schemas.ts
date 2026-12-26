// What /search asks for (P5-S14)
import { z } from 'zod'
import { addErrors, errorsOf } from '@/features/works/field-errors'
import { tidyLine } from '@/features/works/text'
import { isSearchable, SEARCH_CHIPS, unhyphened } from './state'

const QUERY_MAX = 100

/** The screen sends `tidySearch(…)`, so a query is never too long there. */
export const searchSchema = z
  .object({ q: z.string(), section: z.enum(SEARCH_CHIPS).default('all') })
  .transform((v) => ({ ...v, q: tidyLine(unhyphened(v.q)) }))
  .superRefine(({ q }, ctx) =>
    addErrors(
      ctx,
      errorsOf({ q: isSearchable(q) ? [...q].length > QUERY_MAX && 'errors.invalid_input' : 'search.minChars' }),
    ),
  )
