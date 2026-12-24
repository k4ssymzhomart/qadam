'use client'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { Notice } from '@/components/ui/notice'
import { PromoCard } from '@/components/ui/promo-card'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { useMessage } from '@/i18n/use-message'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { useRun } from '@/lib/use-run'
import { useSheet, type SheetState } from '@/lib/use-sheet'
import { submitSchoolJoinCode } from '../actions'

type ConfirmSchoolSheetProps = Omit<SheetState, 'onAfterClose'> &
  Partial<SheetState> & { pending: boolean; run: ReturnType<typeof useRun>[1] }

/**
 * «Подтверди школу» (docs/02 §7.5): from the home card, the hero button and every action that needs membership. Render
 * it through `useSheet` while it is open, so the next opening starts without the last code and its error. `useRun` stays
 * in what opens it: that leaves the page with the confirmation, and the hook then looks after the focus.
 */
export function ConfirmSchoolSheet({ pending, run, ...sheet }: ConfirmSchoolSheetProps) {
  const t = useTranslations('home')
  const tOnb = useTranslations('onboarding')
  const tUi = useTranslations('ui')
  const message = useMessage()
  const toast = useToast()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [locked, setLocked] = useState(false)
  const formId = useId() // /home can hold this sheet twice: from the hero button and from the card
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)

  const submit = () => {
    if (locked || pending || !sheet.open) return
    setError(undefined)
    run(async () => {
      const result = await submitSchoolJoinCode({ code })
      if (!result.ok) {
        if (result.error.key === 'errors.rate_limited') return setLocked(true)
        return setError(message(result.error.key))
      }
      if (!result.data.verified) return setError(tOnb('wrongCode'))
      sheet.onClose()
      toast.show({ message: t('confirmed') })
    })
  }
  return (
    <Sheet
      {...sheet}
      dismissible={!pending}
      art="gradcap"
      title={t('title.confirmSchool')}
      description={tOnb('schoolCodeHelper')}
      data-testid="confirm-school-sheet"
      footer={
        <>
          <Button
            type="submit"
            form={formId}
            block
            loading={pending}
            aria-disabled={locked || undefined}
            data-testid="confirm-school-submit"
          >
            {t('confirm')}
          </Button>
          <Button variant="ghost" block disabled={pending} onClick={sheet.onClose}>
            {tUi('cancel')}
          </Button>
        </>
      }
    >
      <form
        ref={form}
        id={formId}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          arm()
          submit()
        }}
        onInput={disarm}
      >
        <CodeField
          mask="school"
          label={tOnb('schoolCode')}
          value={code}
          onValueChange={setCode}
          error={error}
          locked={locked}
          data-testid="confirm-school-code"
        />
        {locked && (
          <Notice tone="danger" live="alert" data-testid="confirm-school-locked">
            {t('tooManyCodes')}
          </Notice>
        )}
        <p className="text-small text-muted">{t('noCodeNote')}</p>
      </form>
    </Sheet>
  )
}

/** The hero's ink button while the school has not confirmed the student (rule 4). */
export function ConfirmSchoolButton({ label }: { label: string }) {
  const { value, show, sheet } = useSheet<true>()
  const [pending, run] = useRun()
  return (
    <>
      <Button block onClick={() => show(true)} data-testid="home-cta">
        {label}
      </Button>
      {value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />}
    </>
  )
}

/** The lilac card: `declined` after a teacher answered «Не наш ученик». */
export function ConfirmSchoolCard({ declined }: { declined: boolean }) {
  const t = useTranslations('home')
  const { value, show, sheet } = useSheet<true>()
  const [pending, run] = useRun()
  return (
    <>
      <PromoCard
        art="gradcap"
        title={t(declined ? 'declinedTitle' : 'title.confirmSchool')}
        body={t(declined ? 'declinedBody' : 'verifyBody')}
        action={{ label: t('enterCode'), onClick: () => show(true), testId: 'confirm-school-open' }}
        data-testid="confirm-school-card"
      />
      {value && <ConfirmSchoolSheet {...sheet} pending={pending} run={run} />}
    </>
  )
}
