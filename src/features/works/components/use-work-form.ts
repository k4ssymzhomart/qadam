'use client'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { useToast } from '@/components/ui/toast'
import type { FormError } from '@/features/admin/types'
import { useMessage } from '@/i18n/use-message'
import type { AppError } from '@/lib/errors'
import { useAct } from '@/lib/use-act'
import { submitWork } from '../actions'
import type { DraftValues } from '../draft-copy'
import type { DraftText } from '../draft-merge'
import { askedFields, waitingFields } from '../draft-saver'
import type { FieldErrors } from '../field-errors'
import { checkWorkReady, hidesName } from '../schemas'
import type { WorkForm } from '../types'
import type { FileManagerHandle } from './file-manager'
import { useReviewer } from './use-reviewer'
import { useWorkDraft } from './use-work-draft'
import { fieldOf, useWorkErrors } from './use-work-errors'
import type { SubjectFieldsHandle, WorkField } from './work-fields'

/** `firstSubmit`: nothing of mine was ever sent before */
export type Sent = { firstSubmit: boolean }
type Outcome = { onOk: (sent: Sent) => void | Promise<void>; onError: (error: AppError) => boolean }
type Leaving = {
  /** Everything is saved and nothing is on its way any more */
  leave: () => void
  /** These fields keep the rest from being saved; the page shows them already */
  onWrong: (wrong: FieldErrors) => void
}

/** The fields that know what is typed in them but not added yet; null while they are not on the page */
type Fields = { files: RefObject<FileManagerHandle | null>; subject: RefObject<SubjectFieldsHandle | null> }

const isEmpty = (errors: FieldErrors) => Object.keys(errors).length === 0
/** A file that did not arrive is not in the work, and nobody would notice: the list may be on another step. */
const NOT_THERE: FieldErrors = { files: { key: 'hackathons.fileFailed' } }

/**
 * What the builder and the editor of a work have in common: the draft with its files and mistakes, and what has to be true
 * before somebody leaves or sends it. Where a mistake is shown, and where the browser goes then, only the screen knows.
 */
export function useWorkForm(form: WorkForm, { files: manager, subject }: Fields) {
  const t = useTranslations('projects.builder')
  const toast = useToast()
  const message = useMessage()
  const [pending, act] = useAct()
  const { errors, refused, edited, retry, show, onError } = useWorkErrors()

  /** `files`: how many are in the work; `busy`: one is on its way */
  const [{ files, busy }, setAttached] = useState({ files: form.files.length, busy: false })
  const [draft, saver] = useWorkDraft(form, busy)
  const { values } = draft
  const { reviewer, pick } = useReviewer({
    of: { viewerId: form.viewerId, id: draft.id, hackathonId: form.hackathon?.id ?? null },
    reviewers: form.reviewers,
    before: form.values.reviewerId,
  })
  const [noSurname, setNoSurname] = useState(false)
  const [young, setYoung] = useState(form.young)
  const isAuthor = form.signature !== null

  const change = (changed: Partial<DraftValues>) => {
    saver.change(changed)
    for (const field of Object.keys(changed)) edited(field as WorkField)
    if ('links' in changed) edited('files')
    if ('authorDisplay' in changed || 'visibility' in changed) edited('noSurname')
  }

  // What is wrong ----------------------------------------------------------------------------------------------------

  /** A tag or a link that was typed but not added yet is added now; the field says so when it cannot be. */
  const take = () => {
    const tags = subject.current?.takeTag() ?? { ok: true, tags: values.tags }
    const links = manager.current ? manager.current.takeLink() : values.links
    const wrong: FieldErrors<WorkField> = {
      ...(!tags.ok && { tags: { key: tags.key } }),
      ...(!links && { link: { key: manager.current!.wrongLink()! } }),
    }
    return { values: { ...values, ...(tags.ok && { tags: tags.tags }), ...(links && { links }) }, wrong }
  }
  /** Everything that «Отправить» finds wrong; {} when the question may come */
  const check = (): FieldErrors<WorkField> => {
    const { values, wrong } = take()
    const found: FieldErrors<WorkField> = {
      ...checkWorkReady({ ...values, young, isAuthor, files, noSurnameConfirmed: noSurname }),
      ...wrong,
      ...askedFields(draft.asked),
    }
    if (form.hackathon) delete found.subject // nobody is asked for the subject of what a team makes there
    if (found.link) delete found.files // once it is right, the link is enough
    if (form.withOthers) delete found.files // a teammate may have added one since: the server looks
    return manager.current?.failed() ? { ...found, ...NOT_THERE } : found
  }
  const unsaved = (): AppError => saver.getSnapshot().refusal ?? { key: 'projects.builder.saveFailed' }

  // Leaving ----------------------------------------------------------------------------------------------------------

  const uploads = useRef({ busy, waiting: [] as (() => void)[] })
  useEffect(() => {
    uploads.current.busy = busy
    if (!busy) uploads.current.waiting.splice(0).forEach((go) => go())
  }, [busy])

  const [asking, setAsking] = useState(false)
  /** «Сохранить черновик?» While it asks nothing is saved by itself: the answer may be no. */
  const ask = (on: boolean) => {
    saver.hold(on)
    setAsking(on)
  }
  const [leaving, setLeaving] = useState(false)
  const afterwards = useRef<() => void>(undefined)

  const saveAndLeave = async (saved: string, { leave, onWrong }: Leaving) => {
    if (leaving) return
    setLeaving(true)
    const stay = (wrong: FieldErrors) => {
      setLeaving(false)
      const tell = () => {
        if (show(wrong)) return onWrong(wrong)
        const { key, values } = unsaved()
        toast.show({ message: message(key, values), tone: 'error' })
      }
      if (!asking) return tell()
      afterwards.current = tell // the sheet gives the focus back first
      ask(false)
    }

    const { wrong } = take()
    saver.hold(false)
    const id = await saver.flush()
    const now = saver.getSnapshot()
    if (now.dirty) Object.assign(wrong, waitingFields(now))
    if (!id || !isEmpty(wrong)) return stay(wrong)
    if (uploads.current.busy) await new Promise<void>((go) => uploads.current.waiting.push(go))
    if (manager.current?.failed()) return stay(NOT_THERE)
    setAsking(false)
    toast.show({ message: saved })
    leave()
  }

  return {
    draft,
    saver,
    files,
    busy,
    pending,
    act,
    /** For the fields of `work-fields.tsx` */
    fields: { values, onChange: change, errors },
    /** For `TextFields`, where two may write at the same time */
    texts: {
      asked: draft.asked,
      onSettle(field: DraftText, stays: 'mine' | 'theirs') {
        saver.settle(field, stays)
        edited(field)
      },
    },
    errors,
    refused,
    edited,
    retry,
    show,
    onError(error: FormError) {
      // It asks about names in files, so there is one, although this page lists none: a teammate has just added it. And under
      // a name it asks only when outsiders are not to read this one.
      const asked = [error, ...(error.more ?? [])].some(({ field }) => field === 'noSurname')
      if (asked) setAttached((now) => ({ ...now, files: now.files || 1 }))
      if (asked && values.authorDisplay === 'name') setYoung(true)
      return onError(error)
    },
    /** On the element around the fields: a text that is typed is saved when its field is left, and its mistake goes. */
    page: {
      onBlur: saver.soon,
      onInput: (event: FormEvent) => {
        const field = fieldOf((event.target as Element).id)
        if (field) edited(field)
      },
    },
    attach: (now: { files: unknown[]; busy: boolean }) => {
      setAttached({ files: now.files.length, busy: now.busy })
      edited('files')
    },

    reviewer,
    setReviewer(id: string | null) {
      pick(id)
      edited('reviewerId')
    },
    /** The files may show the name that the page hides (N5) */
    asksSurname: files > 0 && hidesName({ ...values, young }),
    isAuthor,
    noSurname,
    setNoSurname(confirmed: boolean) {
      setNoSurname(confirmed)
      edited('noSurname')
    },

    take,
    check,
    unsaved,
    /** Something would be lost now: the page asks before it goes */
    open: draft.dirty || busy,
    asking,
    ask,
    asked() {
      afterwards.current?.()
      afterwards.current = undefined
    },
    leaving,
    saveAndLeave,
    /** «Выйти без сохранения» */
    drop() {
      saver.drop()
      setAsking(false)
    },
    uploading: () => void toast.show({ message: t('uploading') }),
    send: (outcome: Outcome) =>
      act(
        () =>
          saver.submit<Sent>((draft) =>
            submitWork({ ...draft, reviewerId: reviewer?.id ?? null, noSurnameConfirmed: noSurname }),
          ),
        outcome,
      ),
  }
}
export type WorkFormState = ReturnType<typeof useWorkForm>
