// Input of the actions on works (P4 §5.5) and the checks of the builder. The browser and the server run the same checks, so
// a mistake has the same words in both places. The database checks every rule again; nothing here grants a right.
import { z } from 'zod'
import {
  FILE_MAX_BYTES,
  FILES_PER_WORK,
  WORK_DESCRIPTION,
  WORK_LINKS_MAX,
  WORK_TAG_MAX,
  WORK_TAGS_MAX,
  WORK_TITLE,
} from '@/config/limits'
import { WORK_SUBJECTS, type WorkSubject } from '@/config/subjects'
import { addErrors, errorsOf, type FieldErrors } from './field-errors'
import { extFromMime, isStoragePath, sanitizeFileName, WORK_FILE_TYPES, type WorkMime } from './files'
import { parseWorkLink } from './links'
import { fits, tidyLine, tidyText } from './text'
import type { AuthorDisplay, WorkLink, WorkType, WorkVisibility } from './types'

const id = z.uuid()
/** The form holds null for «none»; the actions only ask whether it is there. */
const optionalId = id.nullish().transform((v) => v ?? undefined)
const visibility = z.enum(['private', 'school', 'public']) satisfies z.ZodType<WorkVisibility>
const authorDisplay = z.enum(['name', 'pseudonym', 'anonymous']) satisfies z.ZodType<AuthorDisplay>

// The fields -------------------------------------------------------------------------------------------------------

/** What the works of the seed say. Their authors change a text and send it again without looking at the subject. */
const SUBJECT_WORDS = new Map<string, WorkSubject>([
  ...WORK_SUBJECTS.map((key) => [key, key] as const),
  ['химия', 'chemistry'],
  ['информатика', 'informatics'],
  ['физика', 'physics'],
  ['литература', 'russian'],
  ['биология', 'biology'],
])
/** The key for `works.subject`; null when it is empty or not a subject of the list */
export const workSubject = (text: string): WorkSubject | null => SUBJECT_WORDS.get(tidyLine(text).toLowerCase()) ?? null

/** As the database keeps them: lower case, each once */
export const tidyTags = (tags: readonly string[]): string[] => [
  ...new Set(tags.map((tag) => tidyLine(tidyLine(tag).replace(/^#+/, '')).toLowerCase()).filter(Boolean)),
]

type LinkInput = { url: string }
const tidyLinks = (links: readonly LinkInput[]): WorkLink[] => {
  const byUrl = new Map<string, WorkLink>()
  for (const link of links.map(({ url }) => parseWorkLink(url))) if (link) byUrl.set(link.url, link)
  return [...byUrl.values()]
}

const wrongTitle = (title: string) =>
  !fits(tidyLine(title), WORK_TITLE.min, WORK_TITLE.max) && 'projects.builder.errTitle'
const wrongDescription = (description: string, min: number) => {
  const { length } = tidyText(description)
  if (length < min) return 'errors.description_too_short'
  return length > WORK_DESCRIPTION.max && 'projects.builder.errDescription'
}
const wrongTags = (tags: readonly string[]) => {
  const tidy = tidyTags(tags)
  return (tidy.length > WORK_TAGS_MAX || tidy.some((t) => t.length > WORK_TAG_MAX)) && 'projects.builder.errTags'
}
const wrongLinks = (links: readonly LinkInput[]) => {
  if (links.some(({ url }) => !parseWorkLink(url))) return 'projects.builder.linkHttps'
  return tidyLinks(links).length > WORK_LINKS_MAX && 'projects.builder.linksMax'
}

// The builder ------------------------------------------------------------------------------------------------------

export type WorkFieldErrors = FieldErrors<'title' | 'description' | 'subject' | 'tags' | 'files' | 'noSurname'>
type StepValues = {
  title: string
  description: string
  subject: string
  tags: readonly string[]
  links: readonly LinkInput[]
  /** How many are uploaded */
  files: number
}
type Signature = { authorDisplay: AuthorDisplay; noSurnameConfirmed: boolean }

/** «Далее» in the builder: what this step still needs, {} when nothing */
export function checkStep(step: 'text' | 'subject' | 'files', values: StepValues): WorkFieldErrors {
  switch (step) {
    case 'text':
      return errorsOf({
        title: wrongTitle(values.title),
        description: wrongDescription(values.description, WORK_DESCRIPTION.min),
      })
    case 'subject':
      return errorsOf({
        subject: !workSubject(values.subject) && 'projects.builder.errSubject',
        tags: wrongTags(values.tags),
      })
    case 'files':
      return errorsOf({ files: values.files + values.links.length === 0 && 'errors.file_or_link_required' })
  }
}

/** The page hides the name, but the files may still show it (N5), so the student looks once more. */
const checkSurname = ({ files, authorDisplay, noSurnameConfirmed }: Signature & { files: number }) =>
  errorsOf({
    noSurname: files > 0 && authorDisplay !== 'name' && !noSurnameConfirmed && 'projects.builder.noSurnameRequired',
  })

/** «Отправить на проверку»: everything that is still missing, top to bottom */
export const checkWorkReady = (values: StepValues & Signature): WorkFieldErrors => ({
  ...checkStep('text', values),
  ...checkStep('subject', values),
  ...checkStep('files', values),
  ...checkSurname(values),
})

/** The final materials of a hackathon team: the title is ours, and nobody asks for a subject. */
export const checkMaterials = (
  values: Pick<StepValues, 'description' | 'links' | 'files'> & Signature,
): FieldErrors<'description' | 'files' | 'noSurname'> => ({
  ...errorsOf({
    description: wrongDescription(values.description, WORK_DESCRIPTION.min),
    files: values.files + values.links.length === 0 && 'errors.file_or_link_required',
  }),
  ...checkSurname(values),
})

/**
 * `saveWorkDraft`. Only the type and the title have to be right: everything else may wait until the work is sent. A field
 * that is missing stays as it is in the database, an empty one is emptied. WorkFormValues go in as they are.
 */
export const workDraftSchema = z
  .object({
    id: optionalId,
    type: (z.enum(['project', 'research']) satisfies z.ZodType<WorkType>).nullish(),
    title: z.string(),
    description: z.string().nullish(),
    subject: z.string().nullish(),
    tags: z.array(z.string()).optional(),
    links: z.array(z.object({ url: z.string() })).optional(),
    visibility: visibility.optional(),
    authorDisplay: authorDisplay.optional(),
    teamId: optionalId,
    hackathonId: optionalId,
  })
  .superRefine((v, ctx) =>
    addErrors(
      ctx,
      errorsOf({
        type: !v.type && 'projects.builder.errType',
        title: wrongTitle(v.title),
        description: wrongDescription(v.description ?? '', 0),
        subject: tidyLine(v.subject ?? '') !== '' && !workSubject(v.subject!) && 'projects.builder.errSubject',
        tags: wrongTags(v.tags ?? []),
        links: wrongLinks(v.links ?? []),
      }),
    ),
  )
  .transform((v) => ({
    ...v,
    type: v.type!,
    title: tidyLine(v.title),
    description: v.description === undefined ? undefined : tidyText(v.description ?? '') || null,
    subject: v.subject === undefined ? undefined : workSubject(v.subject ?? ''),
    tags: v.tags && tidyTags(v.tags),
    links: v.links && tidyLinks(v.links),
  }))
export type WorkDraftInput = z.input<typeof workDraftSchema>
export type WorkDraft = z.output<typeof workDraftSchema>

// Files ------------------------------------------------------------------------------------------------------------

/** The row of an object that the browser has already put into Storage */
export const attachFileSchema = z
  .object({
    workId: id,
    storagePath: z.string(),
    fileName: z.string(),
    mimeType: z.enum(Object.keys(WORK_FILE_TYPES) as WorkMime[]),
    sizeBytes: z.number().int().min(1).max(FILE_MAX_BYTES),
    sortOrder: z.number().int().min(0).max(1000),
  })
  .refine((v) => isStoragePath(v.storagePath, v.workId, v.mimeType), { path: ['storagePath'] })
  .transform((v) => ({ ...v, fileName: sanitizeFileName(v.fileName, extFromMime(v.mimeType)) }))

export const fileIdSchema = z.object({ fileId: id })
/** The name without a promise about its end: the action adds the extension of the stored type with `sanitizeFileName`. */
export const renameFileSchema = z
  .object({ fileId: id, fileName: z.string() })
  .superRefine((v, ctx) =>
    addErrors(ctx, errorsOf({ fileName: !/[\p{L}\p{N}]/u.test(v.fileName) && 'projects.builder.errFileName' })),
  )
  // Typed by a person, «12/2026» is a date and not a folder.
  .transform((v) => ({ ...v, fileName: sanitizeFileName(v.fileName.replace(/[\\/]+/g, '-')) }))
export const reorderFilesSchema = z.object({
  workId: id,
  orderedIds: z
    .array(id)
    .min(1)
    .max(FILES_PER_WORK)
    .refine((ids) => new Set(ids).size === ids.length),
})
/** null takes the cover away */
export const coverSchema = z
  .object({ workId: id, coverPath: z.string().nullable() })
  .refine((v) => v.coverPath === null || isStoragePath(v.coverPath, v.workId, 'image/jpeg'), { path: ['coverPath'] })

export const workFileUrlSchema = z.object({ workId: id, fileId: id, download: z.boolean().default(false) })

// The work ---------------------------------------------------------------------------------------------------------

export const workIdSchema = z.object({ workId: id })
/** `reviewerId` empty: any teacher of the school */
export const submitWorkSchema = z.object({ workId: id, reviewerId: optionalId, noSurnameConfirmed: z.boolean() })
/** `noSurnameConfirmed`: the box that appears when the name is about to be hidden on a work with files */
export const workPrivacySchema = z
  .object({
    workId: id,
    visibility: visibility.optional(),
    authorDisplay: authorDisplay.optional(),
    noSurnameConfirmed: z.boolean().optional(),
  })
  .refine((v) => v.visibility !== undefined || v.authorDisplay !== undefined)
