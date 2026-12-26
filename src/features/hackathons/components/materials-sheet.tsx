'use client'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ConfirmSheet } from '@/components/ui/confirm-sheet'
import { Notice } from '@/components/ui/notice'
import { Sheet } from '@/components/ui/sheet'
import { TextArea } from '@/components/ui/text-area'
import { useToast } from '@/components/ui/toast'
import { WORK_DESCRIPTION } from '@/config/limits'
import { FileManager, type FileManagerHandle } from '@/features/works/components/file-manager'
import { OtherText } from '@/features/works/components/other-text'
import { SurnameBox } from '@/features/works/components/surname-box'
import { useWorkDraft } from '@/features/works/components/use-work-draft'
import { askedFields } from '@/features/works/draft-saver'
import type { FieldErrors } from '@/features/works/field-errors'
import { checkMaterials, hidesName } from '@/features/works/schemas'
import type { WorkForm } from '@/features/works/types'
import { useMessage } from '@/i18n/use-message'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useLeaveGuard } from '@/lib/use-leave-guard'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { submitFinalMaterials } from '../actions'
import type { MyHackathonTeam } from '../types'
import { useNextFocus } from './use-next-focus'

type Field = 'description' | 'files' | 'noSurname'
/** Of the draft: the rest is changed in the editor only */
const SHOWN = ['description', 'links'] as const
type MaterialsSheetProps = SheetState & {
  hackathonId: string
  team: Pick<MyHackathonTeam, 'id' | 'isLead' | 'submittedAt'>
  /** The draft of the whole team, read when the sheet was opened */
  form: WorkForm
  /** False when the materials are in or the time is over, also while the sheet is open */
  taken: boolean
  submitUntil: string | null
}

/**
 * The final materials (P4-S15): files, links and a few words, which everybody in the team can add and only the lead can
 * send. Files are saved at once, the rest like any draft. Rendered while it is open.
 */
export function MaterialsSheet({ hackathonId, team, form, taken, submitUntil, ...sheet }: MaterialsSheetProps) {
  const t = useTranslations('hackathons')
  const tWork = useTranslations('projects')
  const tUi = useTranslations('ui')
  const message = useMessage()
  const toast = useToast()
  const router = useRouter()
  const [, act] = useAct()
  const root = useRef<HTMLDivElement>(null)
  const footer = useRef<HTMLDivElement>(null)
  const invalid = useFocusInvalid(root)
  const manager = useRef<FileManagerHandle>(null)
  const text = useRef<HTMLTextAreaElement>(null)

  const [files, setFiles] = useState({ count: form.files.length, busy: false })
  const [draft, saver] = useWorkDraft(form, files.busy)
  const { description, links } = draft.values
  const { description: otherText } = draft.asked
  const [noSurnameConfirmed, setNoSurnameConfirmed] = useState(false)
  const [errors, setErrors] = useState<FieldErrors<Field>>({})
  const textOf = (field: Field) => {
    const error = errors[field]
    return error && message(error.key, error.values)
  }
  const settle = (...fields: Field[]) => {
    invalid.disarm()
    setErrors((before) => ({ ...before, ...Object.fromEntries(fields.map((field) => [field, undefined])) }))
  }

  const sending = useSheet<true>()
  const stopping = useSheet<true>()
  const release = useLeaveGuard({
    dirty: files.busy,
    asking: stopping.value !== null,
    onBack: () => stopping.show(true),
  })
  const close = () => (files.busy ? stopping.show(true) : sheet.onClose())
  const acted = useNextFocus(footer, taken, sending.value !== null || stopping.value !== null)
  useEffect(() => {
    // Most likely the lead has sent the materials on another phone: the page says so once it is read again
    if (draft.save === 'refused') router.refresh()
  }, [draft.save, router])

  const [young, setYoung] = useState(form.young)
  const isAuthor = form.signature !== null
  const signed = { ...draft.values, young }
  const asksSurname = team.isLead && hidesName(signed) && files.count > 0
  const check = (all = links) => {
    const wrong: FieldErrors<Field> = {
      ...checkMaterials({ ...signed, isAuthor, links: all, files: files.count, noSurnameConfirmed }),
      ...askedFields({ description: otherText }),
    }
    if (form.withOthers) delete wrong.files // a teammate may have added one since: the server looks
    setErrors(wrong)
    if (Object.keys(wrong).length === 0) return true
    invalid.arm()
    return false
  }
  const ask = () => {
    const all = manager.current?.takeLink() // typed, but not added yet
    if (!all) return
    if (files.busy) return toast.show({ message: tWork('builder.uploading') })
    // Once the materials are sent, it could not be added any more
    if (manager.current?.failed()) return toast.show({ message: t('fileFailed'), tone: 'error' })
    if (!check(all)) return
    acted()
    sending.show(true)
  }
  const send = () => {
    const submit = () =>
      saver.submit(
        (draft) => submitFinalMaterials({ ...draft, hackathonId, teamId: team.id, noSurnameConfirmed }),
        SHOWN,
      )
    return act(submit, {
      onOk: () => {
        sending.close()
        sheet.onClose()
      },
      onError: ({ key, field, values }) => {
        // After a lost answer the same tap can be tried again; any other answer ends the question
        if (key !== 'errors.generic' && key !== 'projects.builder.saveFailed') sending.close()
        if (field !== 'description' && field !== 'files' && field !== 'noSurname') return false
        setErrors({ [field]: { key, values } })
        if (field === 'noSurname') {
          // As in `useWorkForm`: a teammate has just added a file, or changed the signature to a name that outsiders do not read
          setFiles((now) => ({ ...now, count: now.count || 1 }))
          if (signed.authorDisplay === 'name') setYoung(true)
        }
        return true
      },
    })
  }

  // Only a problem is spoken: «Черновик сохранён» every few seconds would talk over somebody who is typing
  const saved =
    draft.save === 'saving' ? tWork('builder.saving') : draft.save === 'saved' && !draft.dirty && tWork('builder.saved')
  const problem = !taken
    ? draft.dirty && t('textLeftOut') // the lead was faster
    : draft.save === 'failed'
      ? tWork('builder.saveFailed')
      : draft.save === 'refused' && draft.refusal && message(draft.refusal.key, draft.refusal.values)

  return (
    <Sheet
      {...sheet}
      onClose={close}
      onAfterClose={() => void release().then(sheet.onAfterClose)}
      size="tall"
      width={640}
      title={t('materialsTitle')}
      description={t('materialsHint')}
      footer={
        <div ref={footer} className="flex flex-col">
          {!taken ? (
            <Button variant="soft" block onClick={close}>
              {tUi('close')}
            </Button>
          ) : team.isLead ? (
            <Button block onClick={ask} data-testid="materials-submit">
              {t('submitFinal')}
            </Button>
          ) : (
            <p className="text-label text-muted">{t('onlyLeadSubmits')}</p>
          )}
        </div>
      }
      data-testid="materials-sheet"
    >
      <div ref={root} className="flex flex-col gap-5">
        {team.submittedAt !== null ? (
          <Notice tone="success">{t('submittedAt', { time: team.submittedAt })}</Notice>
        ) : !taken ? (
          <Notice tone="warning" live="alert" data-testid="materials-closed">
            {t('closed')}
          </Notice>
        ) : (
          submitUntil && <p className="text-label">{t('submitUntil', { time: submitUntil })}</p>
        )}
        <FileManager
          ref={manager}
          viewerId={form.viewerId}
          workId={draft.id}
          ensureWork={() => Promise.resolve(draft.id)} // it exists: a text that is not saved yet stops no file
          files={form.files}
          hasCover={form.hasCover}
          usedBytes={form.usedBytes}
          links={links}
          onLinksChange={(next) => {
            settle('files')
            saver.change({ links: next })
            saver.soon()
          }}
          coverable={false}
          readOnly={!taken}
          error={textOf('files')}
          onChange={(state) => {
            setFiles({ count: state.files.length, busy: state.busy })
            settle('files')
          }}
        />
        <div className="flex flex-col gap-3">
          <TextArea
            ref={text}
            label={t('materialsDescription')}
            counter={WORK_DESCRIPTION.max}
            value={description}
            readOnly={!taken}
            error={textOf('description')}
            onChange={(event) => {
              settle('description')
              saver.change({ description: event.target.value })
            }}
            onBlur={saver.soon}
            data-testid="materials-description"
          />
          {taken && otherText !== undefined && (
            <OtherText
              label={t('materialsDescription')}
              text={otherText}
              onSettle={(stays) => {
                saver.settle('description', stays)
                settle('description')
                text.current?.focus()
              }}
              data-testid="other-description"
            />
          )}
        </div>
        {asksSurname && taken && (
          <SurnameBox
            isAuthor={isAuthor}
            checked={noSurnameConfirmed}
            error={textOf('noSurname')}
            onChange={(event) => {
              settle('noSurname')
              setNoSurnameConfirmed(event.target.checked)
            }}
          />
        )}
        <div className="min-h-5 text-small text-muted">
          {taken && saved && <p data-testid="materials-saved">{saved}</p>}
          <p role="status" className="text-danger-ink" data-testid="materials-problem">
            {problem}
          </p>
        </div>
      </div>
      {sending.value && (
        <ConfirmSheet
          {...sending.sheet}
          onAfterClose={() => {
            sending.sheet.onAfterClose()
            // The browser gives the focus back to the button; what the server has found wrong comes first
            if (Object.values(errors).some(Boolean)) invalid.arm()
          }}
          art="envelope"
          title={t('submitConfirm')}
          body={t('submitConfirmBody')}
          confirmLabel={t('submitFinal')}
          onConfirm={send}
          data-testid="materials-confirm"
        />
      )}
      {stopping.value && (
        <ConfirmSheet
          {...stopping.sheet}
          art="hourglass"
          title={t('stopUpload.title')}
          body={t('stopUpload.body')}
          confirmLabel={t('stopUpload.confirm')}
          cancelLabel={t('stopUpload.wait')}
          onConfirm={() => {
            stopping.close()
            sheet.onClose()
          }}
          data-testid="materials-stop"
        />
      )}
    </Sheet>
  )
}
