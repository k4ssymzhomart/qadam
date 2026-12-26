'use client'
// Around the fields of a work: what the last steps of the builder and the editor show alike. The logic is in `useWorkForm`.
import { useTranslations } from 'next-intl'
import type { MouseEvent, Ref } from 'react'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { ErrorSummary, type FieldError } from '@/components/ui/error-summary'
import type { WorkForm } from '../types'
import { FileManager, type FileManagerHandle } from './file-manager'
import { SurnameBox } from './surname-box'
import { useHeldArt } from './use-held-art'
import type { WorkFormState } from './use-work-form'
import { fieldOf } from './use-work-errors'
import { FIELD_ID, type WorkField } from './work-fields'

const LIST_ID = 'builder-errors'

/** Into the middle of the screen: at its edges the bars would cover it */
function toView(id: string) {
  const element = document.getElementById(id)
  element?.focus({ preventScroll: true })
  element?.scrollIntoView({ block: 'center' })
}
export const toField = (field: WorkField) => toView(FIELD_ID[field])
export const toMistakes = () => toView(LIST_ID)

/** Every mistake of the work. It can hold the focus, so that whoever has pressed «Отправить» hears all of them first. */
export function Mistakes({ list, onField }: { list: FieldError[]; onField: (field: WorkField) => void }) {
  return (
    <ErrorSummary
      id={LIST_ID}
      tabIndex={-1}
      errors={list}
      onClick={(event: MouseEvent) => {
        const field = fieldOf((event.target as Element).closest('a')?.hash.slice(1) ?? '')
        if (!field) return
        event.preventDefault()
        onField(field)
      }}
      className="focus:outline-hidden"
    />
  )
}

/** The files and links. Taking it off the page would cancel what is still being uploaded. */
export function WorkFilesField({
  id,
  form,
  work: { saver, fields, attach },
  ref,
}: {
  id: string
  /** What the list starts with */
  form: Pick<WorkForm, 'viewerId' | 'files' | 'hasCover' | 'usedBytes'>
  work: WorkFormState
  ref: Ref<FileManagerHandle>
}) {
  return (
    <FileManager
      ref={ref}
      id={FIELD_ID.files}
      viewerId={form.viewerId}
      workId={id}
      ensureWork={saver.flush}
      files={form.files}
      hasCover={form.hasCover}
      usedBytes={form.usedBytes}
      onChange={attach}
      links={fields.values.links}
      onLinksChange={(links) => {
        fields.onChange({ links })
        saver.soon() // its row looks saved, like those of the files
      }}
      error={fields.errors.files}
    />
  )
}

export function SurnameCheck({ work }: { work: WorkFormState }) {
  if (!work.asksSurname) return null
  return (
    <SurnameBox
      id={FIELD_ID.noSurname}
      isAuthor={work.isAuthor}
      error={work.errors.noSurname}
      checked={work.noSurname}
      onChange={(event) => work.setNoSurname(event.target.checked)}
    />
  )
}

/** The question behind the ✕ while something is not saved, or a file is on its way (P4-S1). */
export function LeaveSheet({
  work,
  title,
  onSave,
  onLeave,
}: {
  work: WorkFormState
  title: string
  onSave: () => Promise<void>
  /** Without saving */
  onLeave: () => void
}) {
  const t = useTranslations('projects.builder')
  useHeldArt('document')
  return (
    <ConfirmSheet
      open={work.asking}
      onClose={() => work.ask(false)}
      onAfterClose={work.asked}
      art="document"
      title={title}
      body={work.busy ? t('uploading') : t('leaveBody')}
      confirmLabel={t('saveAndLeave')}
      onConfirm={onSave}
      cancelLabel={t('leaveWithoutSaving')}
      onCancel={() => {
        work.drop()
        onLeave()
      }}
      data-testid="builder-leave"
    />
  )
}
