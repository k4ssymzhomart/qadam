// What stands between a draft and a teacher, before anybody presses «Отправить на проверку» on its page. The same checks
// as in `submitWork`, which has the last word.
import type { FieldErrors } from './field-errors'
import { checkWorkReady, hidesName } from './schemas'
import type { WorkForm } from './types'

/** `viewerId` and `reviewers`: the teacher can still be picked where the draft is sent from */
export type DraftCheck = Pick<WorkForm, 'viewerId' | 'version' | 'reviewers'> & {
  isAuthor: boolean
  /** The teacher it went to the last time; null: any teacher of the school */
  reviewer: { id: string; name: string } | null
  /** By field, top to bottom; {} when it can be sent */
  missing: FieldErrors
  /** The page hides the name, but the files may still show it (N5): the student confirms that they do not */
  asksSurname: boolean
}

export function checkDraft({
  viewerId,
  values,
  version,
  files,
  signature,
  young,
  withOthers,
  hackathon,
  reviewers,
}: Pick<
  WorkForm,
  'viewerId' | 'values' | 'version' | 'files' | 'signature' | 'young' | 'withOthers' | 'hackathon' | 'reviewers'
>): DraftCheck {
  const reviewer = reviewers.find(({ id }) => id === values.reviewerId)
  const isAuthor = signature !== null
  const signed = { ...values, young }
  const missing = checkWorkReady({ ...signed, isAuthor, files: files.length, noSurnameConfirmed: true })
  if (hackathon) delete missing.subject // nobody is asked for the subject of final materials
  // Nothing else is missing, and a teammate may have added a file since the page was read: the server looks
  if (withOthers && Object.keys(missing).length === 1) delete missing.files
  return {
    viewerId,
    isAuthor,
    version,
    reviewers,
    reviewer: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
    missing,
    asksSurname: files.length > 0 && hidesName(signed),
  }
}
