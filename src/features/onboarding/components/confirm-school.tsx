'use client'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { Notice } from '@/components/ui/notice'
import { PromoCard } from '@/components/ui/promo-card'
import { Sheet } from '@/components/ui/sheet'
import { useToast } from '@/components/ui/toast'
import { useMessage } from '@/i18n/use-message'
import { useRun } from '@/lib/use-run'
import { submitSchoolJoinCode } from '../actions'

const FORM = 'confirm-school-form'

/** «Подтверди школу» (docs/02 §7.5): from the home card, the hero button and every action that needs membership. */
export function ConfirmSchoolSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('home')
  const tOnb = useTranslations('onboarding')
  const tUi = useTranslations('ui')
  const message = useMessage()
  const toast = useToast()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [locked, setLocked] = useState(false)
  const [pending, run] = useRun()

  const submit = () => {
    if (locked || pending) return
    setError(undefined)
    run(async () => {
      const result = await submitSchoolJoinCode({ code })
      if (!result.ok) {
        if (result.error.key === 'errors.rate_limited') return setLocked(true)
        return setError(message(result.error.key))
      }
      if (!result.data.verified) return setError(tOnb('wrongCode'))
      onClose()
      toast.show({ message: t('confirmed') })
    })
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      art="gradcap"
      title={t('title.confirmSchool')}
      description={tOnb('schoolCodeHelper')}
      data-testid="confirm-school-sheet"
      footer={
        <>
          <Button
            type="submit"
            form={FORM}
            block
            loading={pending}
            aria-disabled={locked || undefined}
            data-testid="confirm-school-submit"
          >
            {t('confirm')}
          </Button>
          <Button variant="ghost" block onClick={onClose}>
            {tUi('cancel')}
          </Button>
        </>
      }
    >
      <form
        id={FORM}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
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
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button block onClick={() => setOpen(true)} data-testid="home-cta">
        {label}
      </Button>
      <ConfirmSchoolSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** The lilac card: `declined` after a teacher answered «Не наш ученик». */
export function ConfirmSchoolCard({ declined }: { declined: boolean }) {
  const t = useTranslations('home')
  const [open, setOpen] = useState(false)
  return (
    <>
      <PromoCard
        art="gradcap"
        title={t(declined ? 'declinedTitle' : 'title.confirmSchool')}
        body={t(declined ? 'declinedBody' : 'verifyBody')}
        action={{ label: t('enterCode'), onClick: () => setOpen(true), testId: 'confirm-school-open' }}
        data-testid="confirm-school-card"
      />
      <ConfirmSchoolSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}
