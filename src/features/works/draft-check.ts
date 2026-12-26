// What stands between a draft and a teacher, before anybody presses «Отправить на проверку» on its page. The same checks
// as in `submitWork`, which has the last word.
import type { FieldErrors } from './field-errors'
import { checkWorkReady } from './schemas'
import type { WorkForm } from './types'

export type DraftCheck = Pick<WorkForm, 'version'> & {
  /** The teacher it went to the last time; null: any teacher of the school */
  reviewer: { id: string; name: string } | null
  /** By field, top to bottom; {} when it can be sent */
  missing: FieldErrors
  /** The page hides the name, but the files may still show it (N5): the student confirms that they do not */
  asksSurname: boolean
}

export function checkDraft({
  values,
  version,
  files,
  hackathon,
  reviewers,
}: Pick<WorkForm, 'values' | 'version' | 'files' | 'hackathon' | 'reviewers'>): DraftCheck {
  const reviewer = reviewers.find(({ id }) => id === values.reviewerId)
  const missing = checkWorkReady({ ...values, files: files.length, noSurnameConfirmed: true })
  if (hackathon) delete missing.subject // nobody is asked for the subject of final materials
  return {
    version,
    reviewer: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
    missing,
    asksSurname: files.length > 0 && values.authorDisplay !== 'name',
  }
}
