'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FormSheet } from '@/components/ui/form-sheet'
import { Glyph } from '@/components/ui/glyph'
import { OptionRow } from '@/components/ui/option-row'
import { TextField } from '@/components/ui/text-field'
import { useAct } from '@/lib/use-act'
import type { SheetState } from '@/lib/use-sheet'
import { useSheet } from '@/lib/use-sheet'
import { recordGuardianConsent } from '../actions'
import { consentMethods, type ConsentMethod } from '../schemas'

type Student = { id: string; name: string }

/** «Отметить согласие» with its sheet (docs/01 §8.6) [N5, N9]. */
export function ConsentButton({ student, onDone }: { student: Student; onDone?: () => void }) {
  const t = useTranslations('teacher.school')
  const { value, show, sheet } = useSheet<Student>()
  // Here and not in the sheet: this button leaves with the saved consent, and `useAct` then looks after the focus
  const [pending, act] = useAct()
  return (
    <>
      <Button
        variant="soft"
        size="sm"
        className="self-start"
        onClick={() => show(student)}
        data-testid="school-consent-open"
      >
        {t('consentRecord')}
      </Button>
      {value && <ConsentSheet student={value} sheet={sheet} pending={pending} act={act} onDone={onDone} />}
    </>
  )
}

type ConsentSheetProps = {
  student: Student
  sheet: SheetState
  pending: boolean
  act: ReturnType<typeof useAct>[1]
  onDone?: () => void
}

function ConsentSheet({ student, sheet, pending, act, onDone }: ConsentSheetProps) {
  const t = useTranslations('teacher.school')
  const tPrivacy = useTranslations('privacy')
  const tSettings = useTranslations('settings')
  const tUi = useTranslations('ui')
  const [received, setReceived] = useState(false)
  const [missing, setMissing] = useState(false)
  const [method, setMethod] = useState<ConsentMethod>('school_form')
  const [guardianName, setGuardianName] = useState('')
  const [guardianContact, setGuardianContact] = useState('')
  const label = { school_form: t('consentPaper'), adult_self: t('consentAdult') }
  const parent = method === 'school_form'

  return (
    <FormSheet
      {...sheet}
      art="scales"
      title={tPrivacy('guardianConsent')}
      description={student.name}
      submitLabel={tSettings('save')}
      submitTestId="consent-save"
      pending={pending}
      onSubmit={() => {
        if (!received) return setMissing(true)
        return act(
          () =>
            recordGuardianConsent({
              userId: student.id,
              granted: true,
              method,
              ...(parent && { guardianName, guardianContact }),
            }),
          {
            done: tUi('saved'),
            onOk: () => {
              sheet.onClose()
              onDone?.()
            },
          },
        )
      }}
      data-testid="consent-sheet"
    >
      <div>
        <Checkbox
          label={t('consentRecorded')}
          checked={received}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? 'consent-missing' : undefined}
          onChange={(e) => {
            setReceived(e.target.checked)
            setMissing(false)
          }}
          data-testid="consent-received"
        />
        {missing && (
          <p id="consent-missing" role="alert" className="flex items-center gap-1.5 text-small text-danger-ink">
            <Glyph name="alert" size={16} />
            {t('consentRequired')}
          </p>
        )}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-small text-muted">{t('consentMethod')}</legend>
        {consentMethods.map((m) => (
          <OptionRow
            key={m}
            type="radio"
            name="consent-method"
            label={label[m]}
            checked={method === m}
            onChange={() => setMethod(m)}
            data-testid={`consent-${m}`}
          />
        ))}
      </fieldset>
      {parent && (
        <>
          <TextField
            label={t('parentName')}
            optional
            maxLength={120}
            autoComplete="off"
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
            data-testid="consent-name"
          />
          <TextField
            label={t('parentContact')}
            optional
            maxLength={120}
            autoComplete="off"
            value={guardianContact}
            onChange={(e) => setGuardianContact(e.target.value)}
            data-testid="consent-contact"
          />
        </>
      )}
    </FormSheet>
  )
}
