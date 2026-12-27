'use client'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CodeField } from '@/components/ui/code-field'
import { useAct } from '@/lib/use-act'
import { useFocusInvalid } from '@/lib/use-focus-invalid'
import { goToCertificate } from '../actions'

/**
 * One field for the code of a certificate, in whichever shape it is typed or pasted (P5-S21). The server reads it and leads
 * to its page; a code that is none stays in the field, with a word about it.
 */
export function VerifyForm() {
  const t = useTranslations('verify')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [pending, act] = useAct()
  const form = useRef<HTMLFormElement>(null)
  const { arm, disarm } = useFocusInvalid(form)
  return (
    <form
      ref={form}
      method="post" // sent before the page has hydrated, a GET would put the code into the address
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
        error={error}
        data-testid="verify-code-input"
      />
      <Button type="submit" block loading={pending} data-testid="verify-submit">
        {t('submit')}
      </Button>
    </form>
  )
}
