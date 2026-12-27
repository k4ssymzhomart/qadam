// Input of the committee's actions (P5 §5.6). Whose list it is and which students are open to committees is decided by the
// database.
import { z } from 'zod'
import { categoryKeys } from '@/config/categories'
import { addErrors, errorsOf } from '@/features/works/field-errors'
import { tidyText } from '@/features/works/text'
import { ACHIEVEMENTS, normalizeCommitteeQuery } from './filters'
import { COMMITTEE_GRADES, HOURS_STEPS, NOTE_MAX } from './types'

const studentId = z.uuid()

/** `note`: that of the star that has just been taken off, when it is put back */
export const shortlistSchema = z.object({ studentId, on: z.boolean(), note: z.string().max(NOTE_MAX).nullish() })

/** «Заметка»; an empty one is none. */
export const shortlistNoteSchema = z
  .object({ studentId, note: z.string().nullable() })
  .transform((v) => ({ ...v, note: tidyText(v.note ?? '') || null }))
  .superRefine(({ note }, ctx) =>
    addErrors(
      ctx,
      errorsOf({
        note: (note ?? '').length > NOTE_MAX && { key: 'common.report.detailsMax', values: { n: String(NOTE_MAX) } },
      }),
    ),
  )

/** The filters as the sheet holds them; what is left out is not chosen. */
const query = z
  .object({
    q: z.string().default(''),
    directions: z.array(z.enum(categoryKeys)).default([]),
    skills: z.array(z.string()).max(100).default([]),
    topics: z.array(z.string()).max(100).default([]),
    achievements: z.array(z.enum(ACHIEVEMENTS)).default([]),
    hours: z.literal(HOURS_STEPS).nullable().default(null),
    gradeMin: z.literal(COMMITTEE_GRADES).nullable().default(null),
    gradeMax: z.literal(COMMITTEE_GRADES).nullable().default(null),
    school: z.uuid().nullable().default(null),
    page: z.number().int().min(1).default(1),
  })
  .transform(normalizeCommitteeQuery)

/** «Показать {n}» */
export const countStudentsSchema = z.object({ query })
/** «Показать ещё»: how many are there already */
export const moreStudentsSchema = z.object({ query, offset: z.number().int().min(0).max(10_000) })
