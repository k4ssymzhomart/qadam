'use client'
import { useTranslations } from 'next-intl'
import { useRef, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { TextField } from '@/components/ui/text-field'
import { suggestEmail } from '../email'

type EmailFieldProps = {
  value: string
  onChange: (email: string) => void
  error?: string
  autoFocus?: boolean
  ref?: RefObject<HTMLInputElement | null>
  'data-testid': string
}

/** The email input of every sign-in form, with a one-tap fix for «gmial.com». */
export function EmailField({ value, onChange, error, ref, ...rest }: EmailFieldProps) {
  const t = useTranslations('auth')
  const own = useRef<HTMLInputElement>(null)
  const input = ref ?? own
  const suggestion = suggestEmail(value.trim())
  return (
    <div className="flex flex-col items-start">
      <TextField
        ref={input}
        label={t('email')}
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        enterKeyHint="go"
        value={value}
        error={error}
        onChange={(e) => onChange(e.target.value)}
        className="w-full"
        {...rest}
      />
      {suggestion && (
        <Button
          variant="ghost"
          className="-ml-4"
          onClick={() => {
            onChange(suggestion)
            input.current?.focus() // the button goes away
          }}
          data-testid="auth-typo"
        >
          {t('typo', { suggestion })}
        </Button>
      )}
    </div>
  )
}
