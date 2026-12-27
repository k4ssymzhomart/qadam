'use client'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { FormSheet } from '@/components/ui/form-sheet'
import { Notice } from '@/components/ui/notice'
import { Stepper } from '@/components/ui/stepper'
import { TextArea } from '@/components/ui/text-area'
import { TextField } from '@/components/ui/text-field'
import { useToast } from '@/components/ui/toast'
import { reissueCertificate } from '@/features/certificates/actions'
import { AWARD_TITLE, HOURS, hoursToSend, REASON } from '@/features/certificates/staff-schemas'
import type { StaffCertificate } from '@/features/certificates/staff-types'
import { fits, tidyLine, tidyText } from '@/features/works/text'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'

type ReissueSheetProps = SheetState & {
  certificate: StaffCertificate
  onDone: () => void
}

/**
 * «Исправить грамоту» (P7-S6): new hours, another title, or only the new name of the person. The old certificate is revoked
 * and the student gets a new one, so something has to be different.
 */
export function ReissueSheet({ certificate, onDone, ...sheet }: ReissueSheetProps) {
  const { code, student, title: written, revoked, bookedHours, nameChanged, nameNow, correctUntil } = certificate
  const t = useTranslations('certificates.staff')
  const toast = useToast()
  const hintId = useId()
  // Not the hours of the certificate: «Изменить часы» may have changed what the student holds since
  const [hours, setHours] = useState(bookedHours ?? 0)
  const [title, setTitle] = useState(written)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<{ title?: string; reason?: string }>({})
  const [pending, act] = useAct()
  const HINT = { title: t('titleHint'), reason: t('reasonHint') }

  const save = () => {
    const newHours = hoursToSend(hours, certificate)
    const line = tidyLine(title)
    const newTitle = line === written ? undefined : line
    const wrong: typeof errors = {}
    if (newTitle !== undefined && !fits(newTitle, AWARD_TITLE.min, AWARD_TITLE.max)) wrong.title = HINT.title
    else if (newHours === undefined && newTitle === undefined && !nameChanged)
      wrong.title = bookedHours === null ? t('nothingChangedTitle') : t('nothingChanged')
    if (!fits(tidyText(reason), REASON.min, REASON.max)) wrong.reason = HINT.reason
    setErrors(wrong)
    if (wrong.title || wrong.reason) return
    return act(() => reissueCertificate({ code, reason, hours: newHours, title: newTitle }), {
      onOk: ({ code: newCode }) => {
        onDone()
        toast.show({ message: t('reissueDone', { code: newCode }), tone: 'success' })
      },
      onError: ({ field }) => {
        if (field !== 'title' && field !== 'reason') return false
        setErrors({ [field]: HINT[field] })
        return true
      },
    })
  }

  return (
    <FormSheet
      {...sheet}
      size="tall"
      title={t('reissue')}
      description={t(revoked ? 'reissueRevokedBody' : 'reissueBody')}
      submitLabel={t('reissueSubmit')}
      submitTestId="certificate-reissue-confirm"
      pending={pending}
      onSubmit={save}
      data-testid="certificate-reissue-sheet"
    >
      <p className="text-small text-muted">
        <span className="block text-body-strong wrap-anywhere text-ink">{student}</span>
        <span className="block">{code}</span>
        {correctUntil && <span className="block">{t('window', { date: correctUntil })}</span>}
      </p>
      {bookedHours !== null && (
        <div className="flex flex-col gap-2">
          <Stepper
            label={t('hours')}
            min={0}
            max={HOURS.max}
            step={HOURS.step}
            value={hours}
            onChange={(next) => {
              setHours(next)
              setErrors(({ reason }) => ({ reason }))
            }}
            aria-describedby={hintId}
            data-testid="certificate-hours"
          />
          <p id={hintId} className="text-small text-muted">
            {t('hoursHint')}
          </p>
        </div>
      )}
      <TextField
        label={t('titleLabel')}
        hint={HINT.title}
        error={errors.title}
        counter={AWARD_TITLE.max}
        value={title}
        onChange={(e) => {
          setTitle(e.target.value)
          setErrors(({ reason }) => ({ reason }))
        }}
        data-testid="certificate-title"
      />
      {nameNow !== null && (
        <Notice tone="info" data-testid="certificate-new-name">
          {t('newName', { name: nameNow })}
        </Notice>
      )}
      <TextArea
        label={t('reason')}
        hint={HINT.reason}
        error={errors.reason}
        counter={REASON.max}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          setErrors(({ title }) => ({ title }))
        }}
        data-testid="certificate-reason"
      />
    </FormSheet>
  )
}
