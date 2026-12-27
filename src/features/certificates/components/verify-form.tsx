'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { goToCertificate } from '../actions'
import { formatCertificateCode } from '../code'

type VerifyFormProps = {
  /** A code from the address that led nowhere: it stands in the field, and only the wrong letter has to be typed again */
  typed?: string
  /** What is wrong with it, for as long as it stands there unchanged */
  problem?: string
}

/**
 * One field for the code of a certificate, in whichever shape it is typed or pasted (P5-S21). The server reads it and leads
 * to its page; a code that is none stays in the field, with a word about it.
 */
export function VerifyForm({ typed = '', problem }: VerifyFormProps) {
  const t = useTranslations('verify')
  const first = formatCertificateCode(typed)
  const [code, setCode] = useState(first)
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  return (
    <form
      ref={form}
      action="/verify" // sent before the page has started: `?code=` leads to the certificate as well (P7 §6)
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (pending) return
        setError(undefined)
        arm()
        void act(() => goToCertificate({ code }), {
          onError: ({ field }, words) => {
            if (field !== 'code') return false
            setError(words)
            return true
          },
        })
      }}
      onInput={disarm}
      className="flex flex-col gap-4"
    >
      <CodeField
        mask="certificate"
        label={t('codeLabel')}
        name="code"
        value={code}
        onValueChange={(typed) => {
          setCode(typed)
          setError(undefined)
        }}
        error={error ?? (pending || code !== first ? undefined : problem)}
        data-testid="verify-code-input"
      />
      <Button type="submit" block loading={pending} data-testid="verify-submit">
        {t('submit')}
      </Button>
    </form>
  )
}
